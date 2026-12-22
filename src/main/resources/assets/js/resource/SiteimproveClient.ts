import {CheckStatus} from '../data/CheckStatus';
import {CheckUrlExists} from '../data/CheckUrlExists';
import {CrawlStatus} from '../data/CrawlStatus';
import {DciOverallScore} from '../data/DciOverallScore';
import {Job} from '../data/Job';
import {PageApi} from '../data/PageApi';
import {PageReportLinks} from '../data/PageReportLinks';
import {PageSummary} from '../data/PageSummary';
import {Site} from '../data/Site';
import {Config, Services} from '../types';
import {ListPagesJson} from './json/ListPagesJson';
import {ListSitesJson} from './json/ListSitesJson';

export class RequestError extends Error {

    constructor(readonly status: number, message: string) {
        super(message);
    }
}

async function request<T>(url: string, signal: AbortSignal, params?: object): Promise<T> {
    if (!url) {
        throw new Error('Unable to fetch widget config');
    }

    const response = await fetch(url, {
        signal,
        method: params ? 'POST' : 'GET',
        headers: params ? {Accept: 'application/json', 'Content-Type': 'application/json'} : {Accept: 'application/json'},
        body: JSON.stringify(params)
    });

    if (!response.ok) {
        const error = await response.json().catch(() => null);
        const message = response.status === 403 ? 'Access denied' : error?.message;
        throw new RequestError(response.status, message || `Siteimprove request failed (HTTP ${response.status}).`);
    }

    return response.json();
}

export class SiteimproveClient {

    constructor(private readonly services: Services, private readonly signal: AbortSignal) {
    }

    static getConfig(url: string, signal: AbortSignal): Promise<Config> {
        return request(url, signal);
    }

    private post<T>(service: keyof Services, params: object): Promise<T> {
        const url = this.services[service];
        if (!url) {
            throw new Error(`Service Url for '${service}' not found in widget config`);
        }
        return request(url, this.signal, params);
    }

    async listSites(): Promise<Site[]> {
        const sites = await this.post<ListSitesJson>('sitesUrl', {page: 1, pageSize: 1000});
        return (sites.items || []).map(Site.fromJson);
    }

    async listPages(siteId: number): Promise<PageApi[]> {
        const pages = await this.post<ListPagesJson>('pagesUrl', {siteId, page: 1, pageSize: 1000});
        return (pages.items || []).map(PageApi.fromJson);
    }

    async checkUrlExists(url: string): Promise<CheckUrlExists> {
        return CheckUrlExists.fromJson(await this.post('checkUrlExistsUrl', {url}));
    }

    async dciOverview(siteId: number): Promise<DciOverallScore> {
        return DciOverallScore.fromJson(await this.post('dciOverviewUrl', {siteId}));
    }

    async crawlStatus(siteId: number): Promise<CrawlStatus> {
        return CrawlStatus.fromJson(await this.post('crawlStatusUrl', {siteId}));
    }

    async pageReportLinks(siteId: number): Promise<PageReportLinks> {
        return PageReportLinks.fromJson(await this.post('linksUrl', {siteId}));
    }

    async checkStatus(siteId: number, pageId: number): Promise<CheckStatus> {
        return CheckStatus.fromJson(await this.post('checkStatusUrl', {siteId, pageId}));
    }

    async pageSummary(siteId: number, pageId: number): Promise<PageSummary> {
        return PageSummary.fromJson(await this.post('pageSummaryUrl', {siteId, pageId}));
    }

    async crawl(siteId: number): Promise<Job> {
        return Job.fromJson(await this.post('crawlUrl', {siteId}));
    }

    async check(siteId: number, pageId: number): Promise<Job> {
        return Job.fromJson(await this.post('checkUrl', {siteId, pageId}));
    }

    async checkByUrl(siteId: number, url: string): Promise<Job> {
        return Job.fromJson(await this.post('checkByUrlUrl', {siteId, url}));
    }
}
