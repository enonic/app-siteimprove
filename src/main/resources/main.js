var cronLib = require('/lib/cron');
var siteImproveLib = require('/lib/siteimprove');
var crawlCtx = require('/lib/crawl/crawl-context');
var bean = __.newBean('com.enonic.app.siteimprove.handler.SiteImproveUrlHandler');
var MAX_ATTEMPTS = 3;

require('/lib/crawl/crawl').init();

function compareUrls(firstUrl, secondUrl) {
    return __.toNativeObject(bean.compareUrls(firstUrl, secondUrl));
}

function normalizeUrl(url) {
    return url.replace(/#.*$/, '').replace(/\/+$/, '').replace(/^https?:\/\/[^/?]+/i, function (origin) {
        origin = origin.toLowerCase();
        return origin.replace(origin.indexOf('https:') === 0 ? /:443$/ : /:80$/, '');
    });
}

function getBody(response) {
    var body = response.body;
    if (response.status >= 400 || body.success === false) {
        var detail = typeof body === 'string' ? body : body.message;
        var message = 'Siteimprove request failed: ' + response.status + ' ' + detail;
        if (response.status === 429 || response.status >= 500) {
            var error = new Error(message);
            error.status = response.status;
            throw error;
        }
        log.error(message);
        return null;
    }
    return body;
}

function recordFailure(error, pending, urls) {
    if (error.status === 429) {
        throw error;
    }
    log.error(error.message);
    urls.forEach(function (url) {
        pending.set(url, pending.get(url) + 1);
    });
}

function processSites(sites, allSites) {
    var crawled = new Set();
    sites.forEach(function (attempt, url) {
        for (var i = 0; i < allSites.length; i++) {
            var site = allSites[i];
            if (!compareUrls(url, site.url)) {
                continue;
            }
            if (!crawled.has(site.id)) {
                crawled.add(site.id);
                try {
                    getBody(siteImproveLib.crawl(site.id));
                } catch (e) {
                    recordFailure(e, sites, [url]);
                    return;
                }
            }
            break;
        }
        sites.delete(url);
    });
}

function pagePath(url) {
    return url.replace(/^https?:\/\/[^/?]+/, '');
}

function groupPages(pages, allSites) {
    var pagesBySite = new Map();
    var siteIds = new Map();
    allSites.forEach(function (site) {
        siteIds.set(normalizeUrl(site.url), site.id);
    });

    pages.forEach(function (attempt, url) {
        var base = url;
        while (base && !siteIds.has(base)) {
            base = base.substring(0, base.lastIndexOf('/'));
        }
        if (base) {
            var siteId = siteIds.get(base);
            if (!pagesBySite.has(siteId)) {
                pagesBySite.set(siteId, new Map());
            }
            pagesBySite.get(siteId).set(pagePath(url), url);
        } else {
            pages.delete(url);
        }
    });
    return pagesBySite;
}

function processPages(siteId, pages, pending) {
    var page = 1;
    do {
        var body = getBody(siteImproveLib.listPages(siteId, String(page), 1000));
        if (!body || !body.items || !body.items.length) {
            break;
        }

        for (var i = 0; i < body.items.length && pages.size; i++) {
            var item = body.items[i];
            if (!item.url || item.id == null) {
                continue;
            }
            var url = normalizeUrl(item.url);
            var path = pagePath(url);
            var published = pages.get(path);
            if (published && (published === url || compareUrls(published, url))) {
                try {
                    getBody(siteImproveLib.check(siteId, item.id));
                    pending.delete(published);
                } catch (e) {
                    recordFailure(e, pending, [published]);
                }
                pages.delete(path);
            }
        }
        page++;
    } while (pages.size && page <= body.total_pages);

    pages.forEach(function (url) {
        pending.delete(url);
    });
}

function collect(urls, pending, attempt) {
    urls.forEach(function (url) {
        var key = normalizeUrl(url);
        if (!pending.has(key) || attempt < pending.get(key)) {
            pending.set(key, attempt);
        }
    });
}

function retry(pending, type, lookupFailed) {
    var retries = [];
    pending.forEach(function (attempt, url) {
        if (lookupFailed) {
            attempt++;
        }
        if (attempt > MAX_ATTEMPTS) {
            log.error('Giving up on ' + url + ' after ' + MAX_ATTEMPTS + ' failed attempts.');
            return;
        }
        if (!retries[attempt]) {
            retries[attempt] = {sites: [], pages: [], attempt: attempt};
        }
        retries[attempt][type].push(url);
    });
    retries.forEach(crawlCtx.setSitesAndPages);
}

function postPublish() {
    var sites = new Map();
    var pages = new Map();
    crawlCtx.takeSitesAndPages().forEach(function (event) {
        collect(event.sites, sites, event.attempt || 1);
        collect(event.pages, pages, event.attempt || 1);
    });

    if (!sites.size && !pages.size) {
        return;
    }

    var lookupFailed = false;
    try {
        var body = getBody(siteImproveLib.listSites(1, 1000));
        if (!body || !body.items) {
            return;
        }

        processSites(sites, body.items);
        groupPages(pages, body.items).forEach(function (urls, siteId) {
            try {
                processPages(siteId, urls, pages);
            } catch (e) {
                recordFailure(e, pages, urls);
            }
        });
    } catch (e) {
        log.error(e.message);
        lookupFailed = e.status !== 429;
    }

    retry(sites, 'sites', lookupFailed);
    retry(pages, 'pages', lookupFailed);
}

cronLib.schedule({
    name: 'crawlTask',
    delay: 1000,
    fixedDelay: 10000,
    callback: postPublish
});
