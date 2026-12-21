import {useEffect, useState} from 'preact/hooks';
import {Job} from '../data/Job';
import {showError} from '../util/Notifications';

type TitleProps = {
    url: string;
    signal: AbortSignal;
    action?: () => Promise<Job>;
    running?: boolean;
    automatic?: boolean;
    crawl?: boolean;
    dates?: Record<string, Date>;
};

export function Title({url, signal, action, running, automatic, crawl, dates = {}}: TitleProps) {
    const [processing, setProcessing] = useState(running || automatic || false);
    const activeTitle = crawl ? 'Start crawling' : 'Check content';
    const processingTitle = crawl ? 'Crawling' : 'Checking';

    async function start() {
        setProcessing(true);
        try {
            const job = await action();
            if (!job.isSuccess()) {
                throw new Error(job.getMessage());
            }
        } catch (error) {
            if (!signal.aborted) {
                setProcessing(false);
                showError(error);
            }
        }
    }

    useEffect(() => {
        if (automatic) {
            start();
        }
    }, []);

    return (
        <div className='siteimprove-title'>
            <a className='link icon-new-tab' href={url} target='_blank' rel='noopener'>{url}</a>
            {action && (
                <button type='button' className={processing ? 'check processing' : 'check'} disabled={processing} onClick={start}>
                    {processing ? processingTitle : activeTitle}
                </button>
            )}
            {Object.entries(dates).map(([name, date]) => !isNaN(date.getTime()) && (
                <div key={name} className='siteimprove-data-line'>
                    <span className='name'>{name}</span>
                    <span className='value'>{date.toLocaleString()}</span>
                </div>
            ))}
        </div>
    );
}
