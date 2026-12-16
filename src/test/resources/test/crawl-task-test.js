var t = require('/lib/xp/testing');
var crawlCtx = require('/lib/crawl/crawl-context');
var runTask;
var calls = [];
var site = 'https://example.org';
var other = 'https://example.org/sub';
var api = {
    listSites: function () {
        calls.push('sites');
        return {status: 200, body: {items: [{id: 1, url: site + '/'}, {id: 2, url: other}]}};
    },
    crawl: function (siteId) {
        calls.push('crawl ' + siteId);
        return {status: 202, body: {success: true}};
    },
    check: function (siteId, pageId) {
        calls.push('check ' + siteId + '/' + pageId);
        return {status: 202, body: {success: true}};
    }
};

t.mock('/lib/cron', {
    schedule: function (options) {
        runTask = options.callback;
    }
});
t.mock('/lib/crawl/crawl', {init: function () {}});
t.mock('/lib/siteimprove', api);

function publish(pages, sites) {
    crawlCtx.setSitesAndPages({sites: sites || [], pages: pages});
}

function list(items, totalPages) {
    return {status: 200, body: {items: items, total_pages: totalPages}};
}

exports.testPublishBatch = function () {
    api.listPages = function (siteId, page, pageSize) {
        calls.push('list ' + siteId + '/' + page + '/' + pageSize);
        if (siteId === 2) {
            return list([{id: 21, url: other + '/a'}], 1);
        }
        if (page === '1') {
            var items = [{id: 10, url: other + '/a'}, {id: 11, url: site + '/a/'}];
            for (var i = 2; i < 1000; i++) {
                items.push({id: i + 100, url: site + '/' + i});
            }
            return list(items, 3);
        }
        return list([{id: 12, url: site + '/b'}], 3);
    };
    require('/main');

    publish([site + '/a', site + '/a']);
    publish([site + '/b']);
    publish(['https://EXAMPLE.org:443/a/', other + '/a']);
    publish([other + '/a']);
    runTask();
    runTask();

    t.assertEquals('sites,list 1/1/1000,check 1/11,list 1/2/1000,check 1/12,list 2/1/1000,check 2/21', calls.join());
};

exports.testSiteCrawl = function () {
    api.listPages = function (siteId, page) {
        calls.push('list ' + siteId + '/' + page);
        if (siteId === 1) {
            return list([{id: 11, url: site + '/a'}], 1);
        }
        return list([{id: 21, url: other + '/a'}], 1);
    };
    require('/main');

    publish([site + '/a', other + '/a', other + '/missing']);
    publish([], [site, site + '/']);
    runTask();
    runTask();

    t.assertEquals('sites,crawl 1,list 1/1,check 1/11,list 2/1,check 2/21', calls.join());
};

exports.testSiteFailure = function () {
    api.listPages = function (siteId) {
        calls.push('list ' + siteId);
        if (siteId === 1) {
            return {status: 500, body: '{"message":"Error reading the siteimprove request."}'};
        }
        return list([{id: 21, url: other + '/a'}], 1);
    };
    require('/main');

    publish([site + '/a', other + '/a']);
    runTask();
    t.assertEquals('sites,list 1,list 2,check 2/21', calls.join());

    calls = [];
    runTask();
    runTask();
    runTask();
    t.assertEquals('sites,list 1,sites,list 1', calls.join());
};

exports.testPageAlias = function () {
    site = 'https://127.0.0.1';
    api.listPages = function () {
        return list([{id: 11, url: 'https://127.1/a'}], 1);
    };
    require('/main');

    publish([site + '/a']);
    runTask();
    t.assertEquals('sites,check 1/11', calls.join());
};

exports.testRetry = function () {
    var limited = true;
    api.listPages = function (siteId, page) {
        calls.push('list ' + siteId + '/' + page);
        if (page === '1') {
            return list([{id: 11, url: site + '/a'}], 2);
        }
        if (limited) {
            limited = false;
            publish([site + '/c']);
            return {status: 429, body: 'Too Many Requests'};
        }
        return list([{id: 12, url: site + '/b'}, {id: 13, url: site + '/c'}], 2);
    };
    require('/main');

    publish([site + '/a', site + '/b']);
    runTask();
    t.assertEquals('sites,list 1/1,check 1/11,list 1/2', calls.join());

    calls = [];
    runTask();
    runTask();
    t.assertEquals('sites,list 1/1,list 1/2,check 1/12,check 1/13', calls.join());
};

exports.testRateLimitedChecks = function () {
    var limited = 3;
    api.listPages = function (siteId) {
        calls.push('list ' + siteId);
        if (siteId === 2) {
            return list([{id: 21, url: other + '/a'}], 1);
        }
        return list([{id: 11, url: site + '/a'}, {id: 12, url: site + '/b'}, {id: 13, url: site + '/c'}], 1);
    };
    api.check = function (siteId, pageId) {
        calls.push('check ' + pageId);
        if (pageId === 12 && limited-- > 0) {
            return {status: 429, body: 'Too Many Requests'};
        }
        return {status: 202, body: {success: true}};
    };
    require('/main');

    publish([site + '/a', site + '/b', site + '/c', other + '/a']);
    runTask();
    t.assertEquals('sites,list 1,check 11,check 12', calls.join());

    calls = [];
    runTask();
    runTask();
    t.assertEquals('sites,list 1,check 12,sites,list 1,check 12', calls.join());

    calls = [];
    runTask();
    runTask();
    t.assertEquals('sites,list 1,check 12,check 13,list 2,check 21', calls.join());
};
