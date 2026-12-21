import {showError} from '../util/Notifications';
import {Title} from './Title';
import {Job} from '../data/Job';
import {CheckByUrlRequest} from '../resource/CheckByUrlRequest';

export class UnindexedPageTitle
    extends Title {

    constructor(url: string, siteId: number) {
        super(url);
        const config = {
            activeTitle: 'Check content',
            processingTitle: 'Checking',
            processing: true,
            clickHandler: () => new CheckByUrlRequest(siteId, url).sendAndParse().then((result: Job) => {
                if (!result.isSuccess()) {
                    showError(result.getMessage());
                }
                return result.isSuccess();
            })
        };
        this.addButton(config);

        config.clickHandler().catch(showError);
    }
}
