var sitesAndPages = [];

exports.setSitesAndPages = function (value) {
    if (value !== null) {
        sitesAndPages.push(value);
    }
};

exports.takeSitesAndPages = function () {
    var result = sitesAndPages;
    sitesAndPages = [];
    return result;
};
