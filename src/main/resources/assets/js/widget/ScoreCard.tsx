import {ComponentChildren} from 'preact';
import {useEffect, useRef, useState} from 'preact/hooks';
import {Data} from '../data/Data';

type CardProps = {
    title: string;
    url: string;
    children: ComponentChildren;
    className: string;
};

function Card({title, url, className, children}: CardProps) {
    return (
        <div className={`siteimprove-card ${className}`}>
            <div className='title'>
                <a className='link icon-new-tab' href={url} target='_blank' rel='noopener'>{title}</a>
            </div>
            {children}
        </div>
    );
}

type DataCardProps = {
    title: string;
    url: string;
    data: Data[];
};

export function DataCard({title, url, data}: DataCardProps) {
    return (
        <Card title={title} url={url} className='siteimprove-data-card'>
            <table className='data-table' cellSpacing='0'>
                <tbody>
                    {data.map(({name, value}) => (
                        <tr key={name}>
                            <td className='name'>{name}</td>
                            <td className='value'>{value}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </Card>
    );
}

function color(score: number) {
    return `hsl(${score}, 70%, 50%)`;
}

function ProgressLine({name, value}: Data) {
    const score = value.toFixed(1);
    return (
        <div className='siteimprove-progress-line'>
            <div className='header'>
                <span className='title'>{name}</span>
                <span className='score'>{score}</span>
            </div>
            <div className='progress-wrapper'>
                <div className='progress' style={{width: `${score}%`, backgroundColor: color(value)}}/>
            </div>
        </div>
    );
}

type ScoreCardProps = {
    title: string;
    url: string;
    score: number;
    data?: Data[];
    children?: ComponentChildren;
    total?: boolean;
};

export function ScoreCard({title, url, score, data, children, total}: ScoreCardProps) {
    const [detailed, setDetailed] = useState(!data);
    const chart = useRef<HTMLDivElement>(null);
    const type = data ? 'site' : 'page';
    const className = `siteimprove-score-card siteimprove-${type}-score-card${total ? ' total-score' : ''}${detailed ? ' detailed' : ''}`;

    useEffect(() => {
        if (detailed) {
            const card = chart.current.parentElement;
            const block = card.nextElementSibling ? 'center' : 'end';
            const timer = setTimeout(() => card.scrollIntoView({block, behavior: 'smooth'}), 350);
            return () => clearTimeout(timer);
        }
    }, [detailed]);

    return (
        <Card title={title} url={url} className={className}>
            <div className='chart-wrapper' ref={chart}>
                <svg className='chart' width='140' height='140' aria-hidden='true'>
                    <circle r='65' cx='70' cy='70' fill='transparent'/>
                    <circle className='progress' r='65' cx='70' cy='70' fill='transparent' pathLength='100'
                            stroke-dasharray='100' stroke-linecap='round' style={{stroke: color(score), strokeDashoffset: 100 - score}}/>
                </svg>
                <span className='points'>{score.toFixed(1)}</span>
            </div>
            {data ? (
                <div className='siteimprove-details' aria-hidden={!detailed}>
                    {data.map(line => <ProgressLine key={line.name} {...line}/>)}
                </div>
            ) : (
                <div className='data-cards-wrapper'>{children}</div>
            )}
            <div className='separator'/>
            {data && (
                <button type='button' className='overview' aria-expanded={detailed} onClick={() => setDetailed(!detailed)}>
                    {detailed ? 'Hide details' : 'Show details'}
                </button>
            )}
        </Card>
    );
}
