import {SiteimproveClient} from '../resource/SiteimproveClient';
import {UrlHelper} from './UrlHelper';

type ValidationResult = {error: string} | {siteId: number, url: string, pageId?: number, isPage: boolean};

export async function validate(client: SiteimproveClient, vhost: string, contentPath: string): Promise<ValidationResult> {
    const sites = await client.listSites();
    const siteId = sites.find(site => UrlHelper.urlsAreEquals(site.getUrl(), vhost))?.getId();
    if (!siteId) {
        return {error: `"${vhost}" is not enabled for your Siteimprove account.`};
    }

    const path = contentPath.split('/').filter(Boolean).slice(1);
    const url = [UrlHelper.normalize(vhost), ...path].join('/');
    if (!path.length) {
        return {siteId, url, isPage: false};
    }

    const pages = await client.listPages(siteId);
    const pageId = pages.find(page => UrlHelper.urlsAreEquals(page.getUrl(), url))?.getId();
    if (pageId == null && !(await client.checkUrlExists(url)).isExist()) {
        return {error: `Siteimprove statistics are not available for "${url}".`};
    }

    return {siteId, pageId, url, isPage: true};
}
