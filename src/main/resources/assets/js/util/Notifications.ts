import {Exception, ExceptionType} from '@enonic/lib-admin-ui/Exception';
import {Store} from '@enonic/lib-admin-ui/store/Store';
import {NotificationList} from '@enonic/ui-kit';
import {createNotifications, Notifications} from '@enonic/ui-utils';
import {createElement, render} from 'preact/compat';

const STORE_KEY = 'siteimprove.notifications';
const POSITION = 'fixed right-0 bottom-0 z-[2005] w-full px-2 pb-2 sm:right-9 sm:bottom-6 sm:max-w-115 sm:p-0 ' +
    'md:right-11.5 md:bottom-7.5 lg:right-15 lg:bottom-10 2xl:right-23 2xl:bottom-15';

function getNotifications(): Notifications {
    const store = Store.instance();
    if (!store.has(STORE_KEY)) {
        const notifications = createNotifications();
        const host = document.body.appendChild(document.createElement('div'));
        render(createElement(NotificationList, {notifications, className: POSITION}), host);
        store.set(STORE_KEY, notifications);
    }
    return store.get(STORE_KEY);
}

export function showError(error: unknown): void {
    const message = error instanceof Exception ? error.getMessage() : error instanceof Error ? error.message : String(error ?? '');
    const type = error instanceof Exception ? error.getType() : ExceptionType.ERROR;
    const tone = type === ExceptionType.WARNING ? 'warning' : type === ExceptionType.INFO ? 'info' : 'error';
    if (tone === 'error') {
        console.error(error);
    }
    getNotifications().notify(tone, message || 'Siteimprove request failed.');
}
