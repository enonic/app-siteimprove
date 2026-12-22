import {createElement, render} from 'preact';
import {SiteimproveWidget} from './widget/SiteimproveWidget';

if (!customElements.get('siteimprove-widget')) {
    customElements.define('siteimprove-widget', class extends HTMLElement {
        connectedCallback() {
            render(createElement(SiteimproveWidget, {configUrl: this.dataset.configServiceUrl}), this);
        }

        disconnectedCallback() {
            render(null, this);
        }
    });
}
