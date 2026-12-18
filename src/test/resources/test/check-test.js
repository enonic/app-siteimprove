var t = require('/lib/xp/testing');
var errorResponse;

t.mock('/lib/http-client', {
    request: function (params) {
        t.assertEquals('POST', params.method);
        t.assertEquals('https://api.siteimprove.com/v2/sites/123456/content/check/page/654321', params.url);
        t.assertEquals('application/json', params.contentType);
        t.assertTrue(params.disableHttp2);

        if (errorResponse) {
            return errorResponse;
        }

        return {
            "status": 202,
            "message": "",
            "body": "{\"success\":true,\"status_code\":0,\"message\":\"OK. Check ordered\"}",
            "contentType": "application/json; charset=utf-8",
            "headers": {
                "access-control-allow-credentials": "true",
                "cache-control": "private",
                "content-length": "66",
                "content-security-policy": "default-src 'none'",
                "content-type": "application/json; charset=utf-8",
                "date": "Wed, 24 Jun 2020 21:35:55 GMT",
                "strict-transport-security": "max-age=15552001; includeSubDomains; preload",
                "vary": "Accept",
                "x-content-type-options": "nosniff",
                "x-frame-options": "DENY",
                "x-rate-limit": "50",
                "x-rate-remaining": "50",
                "x-rate-reset": "0 seconds",
                "x-xss-protection": "1, mode=block"
            },
            "cookies": []
        }
    }
});

exports.testCheck = function () {
    var check = require('/services/check/check');

    var result = check.post({body: '{"siteId":123456,"pageId":654321}'});

    t.assertEquals(202, result.status);
    t.assertTrue(result.body.success);
    t.assertEquals(0, result.body.statusCode);
    t.assertEquals('OK. Check ordered', result.body.message);
};

exports.testCheckError = function () {
    var check = require('/services/check/check');
    var request = {body: '{"siteId":123456,"pageId":654321}'};

    errorResponse = {status: 411, body: '<html>Length Required</html>'};
    t.assertEquals(411, check.post(request).status);

    errorResponse = {status: 429, body: null};
    t.assertEquals(429, check.post(request).status);
};
