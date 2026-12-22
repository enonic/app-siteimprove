import {ComponentChild} from 'preact';
import {useLayoutEffect, useState} from 'preact/hooks';
import {DciOverallScore} from '../data/DciOverallScore';
import {PageReportLinks} from '../data/PageReportLinks';
import {PageSummary} from '../data/PageSummary';
import {SiteimproveClient} from '../resource/SiteimproveClient';
import {showError} from '../util/Notifications';
import {validate} from '../util/SiteimproveValidator';
import {UrlHelper} from '../util/UrlHelper';
import {DataCard, ScoreCard} from './ScoreCard';
import {Title} from './Title';

function SiteCards({siteId, dci, links}: {siteId: number, dci: DciOverallScore, links: PageReportLinks}) {
    const qa = dci.getQA();
    const accessibility = dci.getAccessibility();
    const seo = dci.getSEO();
    const url = `${UrlHelper.SITEIMPROVE_DASHBOARD}/Dci/${siteId}/Overview/Index`;

    return (
        <>
            <ScoreCard title='DCI' score={dci.getTotal()} url={url} total data={[
                {name: 'Quality Assurance', value: qa.getTotal()},
                {name: 'Accessibility', value: accessibility.getTotal()},
                {name: 'SEO', value: seo.getTotal()}
            ]}/>
            <ScoreCard title='QA' score={qa.getTotal()} url={links.getQA()} data={[
                {name: 'Content', value: qa.getContent()},
                {name: 'Freshness', value: qa.getFreshness()},
                {name: 'Security', value: qa.getSecurity()},
                {name: 'UX', value: qa.getUx()}
            ]}/>
            <ScoreCard title='Accessibility' score={accessibility.getTotal()} url={links.getAccessibility()} data={[
                {name: 'Error pages', value: accessibility.getErrorPages()},
                {name: 'Errors', value: accessibility.getErrors()},
                {name: 'Warnings', value: accessibility.getWarnings()}
            ]}/>
            <ScoreCard title='SEO' score={seo.getTotal()} url={links.getSEO()} data={[
                {name: 'Content', value: seo.getContent()},
                {name: 'Mobile', value: seo.getMobile()},
                {name: 'Technical', value: seo.getTechnical()},
                {name: 'UX', value: seo.getUx()}
            ]}/>
        </>
    );
}

function PageCards({siteId, pageId, page}: {siteId: number, pageId: number, page: PageSummary}) {
    const summary = page.getSummary();
    const links = page.getSiteimproveLinks();
    const url = `${UrlHelper.SITEIMPROVE_DASHBOARD}/QualityAssurance/Inspector/${siteId}/${pageId}/Page/Index`;

    return (
        <ScoreCard title='Total Score' score={summary.getDci()} url={url}>
            <DataCard title='QA' data={summary.getQA().toData()} url={links.getQA()}/>
            <DataCard title='Accessibility' data={summary.getAccessibility().toData()} url={links.getAccessibility()}/>
            <DataCard title='SEO' data={summary.getSEO().toData()} url={links.getSEO()}/>
        </ScoreCard>
    );
}

async function loadWidget(configUrl: string, signal: AbortSignal) {
    const {services, vhost, contentPath} = await SiteimproveClient.getConfig(configUrl, signal);
    const client = new SiteimproveClient(services, signal);
    const result = await validate(client, vhost, contentPath);
    if ('error' in result) {
        return <div className='siteimprove-widget error'>{result.error}</div>;
    }

    const {url, siteId, pageId, isPage} = result;
    if (!isPage) {
        const [dci, crawlStatus, links] = await Promise.all([
            client.dciOverview(siteId),
            client.crawlStatus(siteId),
            client.pageReportLinks(siteId)
        ]);
        return (
            <div className='siteimprove-widget site'>
                <Title url={url} signal={signal} crawl running={crawlStatus.isCrawlRunning()}
                       action={crawlStatus.isCrawlEnabled() ? () => client.crawl(siteId) : undefined}
                       dates={{'Last crawl': crawlStatus.getLastCrawl(), 'Next crawl': crawlStatus.getNextCrawl()}}/>
                <SiteCards siteId={siteId} dci={dci} links={links}/>
            </div>
        );
    }

    if (pageId == null) {
        return (
            <div className='siteimprove-widget page'>
                <Title url={url} signal={signal} automatic action={() => client.checkByUrl(siteId, url)}/>
            </div>
        );
    }

    const [status, page] = await Promise.all([client.checkStatus(siteId, pageId), client.pageSummary(siteId, pageId)]);
    return (
        <div className='siteimprove-widget page'>
            <Title url={url} signal={signal} running={status.isCheckingNow()}
                   action={status.isCheckAllowed() ? () => client.check(siteId, pageId) : undefined}
                   dates={{'Last checked': status.getLastSeen()}}/>
            <PageCards siteId={siteId} pageId={pageId} page={page}/>
        </div>
    );
}

export function SiteimproveWidget({configUrl}: {configUrl: string}) {
    const [content, setContent] = useState<ComponentChild>(<div className='siteimprove-spinner' role='status' aria-label='Loading'/>);

    useLayoutEffect(() => {
        const controller = new AbortController();
        loadWidget(configUrl, controller.signal).then(setContent).catch((error) => {
            if (!controller.signal.aborted) {
                setContent(null);
                showError(error);
            }
        });
        return () => controller.abort();
    }, [configUrl]);

    return content;
}
