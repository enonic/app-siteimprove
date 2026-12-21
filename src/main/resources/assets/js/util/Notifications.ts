import {RequestError} from '../resource/SiteimproveClient';
import {NotificationList} from '@enonic/ui-kit';
import {createNotifications, Notifications} from '@enonic/ui-utils';
import {createElement, render} from 'preact/compat';

let notifications: Notifications;
const POSITION = 'fixed right-0 bottom-0 z-[2005] w-full px-2 pb-2 sm:right-9 sm:bottom-6 sm:max-w-115 sm:p-0 ' +
    'md:right-11.5 md:bottom-7.5 lg:right-15 lg:bottom-10 2xl:right-23 2xl:bottom-15';

function getNotifications(): Notifications {
    if (!notifications) {
        notifications = createNotifications();
        const host = document.body.appendChild(document.createElement('div'));
        render(createElement(NotificationList, {notifications, className: POSITION}), host);
    }
    return notifications;
}

export function showError(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error ?? '');
    const tone = error instanceof RequestError && error.status >= 400 && error.status < 500 ? 'warning' : 'error';
    if (tone === 'error') {
        console.error(error);
    }
    getNotifications().notify(tone, message || 'Siteimprove request failed.');
}
