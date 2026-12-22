const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {test} = require('node:test');
const {JSDOM} = require('jsdom');

const bundle = readFileSync('build/resources/main/assets/js/siteimprove.js', 'utf8');
const vhost = 'https://example.org';
const services = {
    sitesUrl: '/sites', pagesUrl: '/pages', dciOverviewUrl: '/dci', linksUrl: '/links',
    crawlStatusUrl: '/crawlstatus', crawlUrl: '/crawl', pageSummaryUrl: '/summary',
    checkStatusUrl: '/checkstatus', checkUrl: '/check', checkUrlExistsUrl: '/exists', checkByUrlUrl: '/checkbyurl'
};

function mount(t, responses) {
    const {window} = new JSDOM('', {runScripts: 'outside-only', pretendToBeVisual: true});
    t.after(() => window.close());
    window.HTMLElement.prototype.scrollIntoView = t.mock.fn();
    const calls = [];
    window.fetch = async (url, {method, body, signal}) => {
        calls.push({url, method, params: body && JSON.parse(body), signal});
        const result = responses[url];
        return result instanceof Response || result instanceof Promise ? result : Response.json(result);
    };
    const host = window.document.body.appendChild(window.document.createElement('div'));
    const root = host.attachShadow({mode: 'open'});
    root.innerHTML = '<siteimprove-widget data-config-service-url="/config"></siteimprove-widget>';
    window.eval(bundle);
    return {window, root, calls};
}

const config = {contentPath: '/site', vhost, services};
const sites = {items: [{id: 12, url: vhost + '/'}]};
const siteResponses = {
    '/config': config,
    '/sites': sites,
    '/dci': {total: 78.5, accessibility: {total: 90}, qa: {total: 85}, seo: {total: 70}},
    '/crawlstatus': {isCrawlEnabled: true, isCrawlRunning: false},
    '/links': {qa: '/qa', accessibility: '/accessibility', seo: '/seo'},
    '/crawl': {success: true}
};
const pageResponses = {
    '/config': {...config, contentPath: '/site/news/item'},
    '/sites': sites,
    '/pages': {items: []},
    '/exists': {exist: true},
    '/checkbyurl': {success: true}
};

test('site scores expand independently and a crawl is submitted once', async t => {
    const {root, calls} = mount(t, siteResponses);
    assert.ok(root.querySelector('.siteimprove-spinner'));
    await t.waitFor(() => assert.ok(root.querySelector('.site')));
    assert.equal(root.querySelectorAll('.siteimprove-score-card').length, 4);
    assert.equal(root.querySelector('.points').textContent, '78.5');
    assert.equal(root.querySelector('circle.progress').style.strokeDashoffset, '21.5');
    const toggle = root.querySelector('.overview');
    toggle.click();
    await t.waitFor(() => assert.ok(toggle.textContent === 'Hide details'));
    assert.equal(root.querySelectorAll('.detailed').length, 1);
    toggle.click();
    await t.waitFor(() => assert.ok(!root.querySelector('.detailed')));
    const button = root.querySelector('.check');
    button.click();
    await t.waitFor(() => assert.ok(button.disabled));
    button.click();
    assert.equal(button.textContent, 'Crawling');
    assert.deepEqual(calls.filter(call => call.url === '/crawl').map(call => call.params), [{siteId: 12}]);
});

test('indexed page shows details and retries after an HTTP 429 warning', async t => {
    const report = {pageReport: {href: '/report'}};
    const responses = {
        ...pageResponses,
        '/pages': {items: [{id: 34, url: vhost + '/news/item'}]},
        '/summary': {
            summary: {dci: {total: 81}, status: {}, accessibility: {}, qa: {}, seo: {}},
            siteimproveLinks: {qa: report, accessibility: report, policy: report, seo: report}
        },
        '/checkstatus': {checkAllowed: true, checkingNow: false},
        '/check': Response.json({message: 'Rate limited'}, {status: 429})
    };
    const {window, root, calls} = mount(t, responses);
    await t.waitFor(() => assert.ok(root.querySelector('.page')));
    assert.equal(root.querySelectorAll('.detailed table').length, 3);
    assert.equal(root.querySelector('.points').textContent, '81.0');
    const button = root.querySelector('.check');
    button.click();
    await t.waitFor(() => assert.ok(window.document.body.textContent.includes('Rate limited')));
    assert.match(window.document.querySelector('[data-component="Toast.Icon"]').className, /fill-warn/);
    assert.equal(button.disabled, false);
    responses['/check'] = {success: true};
    button.click();
    await t.waitFor(() => assert.ok(button.disabled));
    assert.deepEqual(calls.at(-1).params, {siteId: 12, pageId: 34});
    assert.equal(calls.at(-1).method, 'POST');
    assert.ok(!calls.some(call => call.url === '/checkbyurl'));
});

test('an existing unindexed page is automatically checked once', async t => {
    const {window, root, calls} = mount(t, pageResponses);
    window.eval(bundle);
    await t.waitFor(() => assert.ok(calls.some(call => call.url === '/checkbyurl')));
    assert.deepEqual(calls.map(call => call.url), ['/config', '/sites', '/pages', '/exists', '/checkbyurl']);
    assert.deepEqual(calls.at(-1).params, {siteId: 12, url: vhost + '/news/item'});
    assert.equal(root.querySelector('.check').textContent, 'Checking');
});

test('unavailable pages display an inline error without starting a check', async t => {
    const {root, calls} = mount(t, {...pageResponses, '/exists': {exist: false}});
    await t.waitFor(() => assert.ok(root.querySelector('.error')));
    assert.match(root.textContent, /not available/);
    assert.equal(calls.at(-1).url, '/exists');
});

test('HTTP 500 during loading removes the spinner and reports the service error', async t => {
    const {window, root} = mount(t, {...siteResponses, '/dci': Response.json({message: 'Service failed'}, {status: 500})});
    const errors = t.mock.method(window.console, 'error', () => {});
    await t.waitFor(() => assert.ok(window.document.body.textContent.includes('Service failed')));
    assert.equal(errors.mock.calls[0].arguments[0].status, 500);
    assert.equal(root.querySelector('.siteimprove-spinner'), null);
});

test('switching content cancels pending work and ignores late errors', async t => {
    const pending = Promise.withResolvers();
    const {window, root, calls} = mount(t, {...siteResponses, '/config': pending.promise, '/next': config});
    await t.waitFor(() => assert.ok(calls.length === 1));
    root.innerHTML = '<siteimprove-widget data-config-service-url="/next"></siteimprove-widget>';
    assert.ok(calls[0].signal.aborted);
    pending.resolve(Response.json({message: 'Stale'}, {status: 500}));
    await t.waitFor(() => assert.ok(root.querySelector('.site')));
    assert.ok(!window.document.body.textContent.includes('Stale'));
});
