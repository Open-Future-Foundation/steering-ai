/* global CMS, createClass, h */

/*
 * Live preview for the essays and the pages. The editor's preview pane
 * frames the site's own /preview/ page and posts it the entry as it is
 * typed, so what the editor sees is the page the site will build, drawn by
 * the same components. The site code is in src/routes/preview/.
 *
 * Scrolling the form scrolls the page to the same field. The CMS's own Sync
 * Scrolling cannot reach inside the frame, so this does the same job.
 *
 * Images that are uploaded but not yet saved only exist in the browser, so
 * their paths are swapped for the temporary addresses the CMS holds before
 * the entry is sent across. The file's name rides along after a #, so the
 * page can still tell a video from a picture.
 */

const PREVIEW_URL = '/preview';
const MESSAGE = 'sveltia-preview';
// The page follows the form once it stops scrolling, rather than on every frame of the scroll.
const SCROLL_SETTLE_MS = 150;
const IMAGE_PREFIX = '/src/lib/assets/images/';

function withAssetUrls(value, getAsset) {
	if (typeof value === 'string') {
		if (!value.startsWith(IMAGE_PREFIX)) return value;
		const asset = getAsset(value);
		if (!asset || typeof asset.url !== 'string') return value;
		return asset.url.startsWith('blob:') ? `${asset.url}#${value.slice(value.lastIndexOf('/') + 1)}` : asset.url;
	}
	if (Array.isArray(value)) return value.map((item) => withAssetUrls(item, getAsset));
	if (value && typeof value === 'object') {
		return Object.fromEntries(
			Object.entries(value).map(([key, item]) => [key, withAssetUrls(item, getAsset)])
		);
	}
	return value;
}

/** A preview template that draws `kind`: an essay, a page, the homepage or the site settings. */
const sitePreview = (kind) =>
	createClass({
		componentDidMount: function () {
			// The frame posts "ready" to its parent, which is the preview pane, not this script's window.
			this.pane = this.props.window || window;
			this.onMessage = (event) => {
				if (event.origin !== location.origin) return;
				if (event.data && event.data.type === `${MESSAGE}:ready`) {
					this.ready = true;
					this.send();
				}
			};
			this.pane.addEventListener('message', this.onMessage);
			// The form's scroll area holds the fields; find the one at its top, as the CMS does.
			this.onScroll = (event) => {
				const form = event.target;
				if (!(form instanceof Element) || !form.querySelector('[data-key-path]')) return;
				clearTimeout(this.scrollTimer);
				this.scrollTimer = setTimeout(() => this.follow(form), SCROLL_SETTLE_MS);
			};
			document.addEventListener('scroll', this.onScroll, { capture: true, passive: true });
		},

		follow: function (form) {
			if (!this.frame || !this.frame.contentWindow) return;
			const { left, top } = form.getBoundingClientRect();
			const field = document
				.elementsFromPoint(left + 80, top + 1)
				.find((element) => element.matches('[data-key-path]'));
			const keyPath = form.scrollTop > 0 && field ? field.dataset.keyPath : '';
			const box = field ? field.getBoundingClientRect() : { top, height: 1 };
			const ratio = Math.min(1, Math.max(0, (top - box.top) / box.height));
			this.frame.contentWindow.postMessage({ type: `${MESSAGE}:scroll`, keyPath, ratio }, location.origin);
		},

		componentDidUpdate: function () {
			this.send();
		},

		componentWillUnmount: function () {
			this.pane.removeEventListener('message', this.onMessage);
			document.removeEventListener('scroll', this.onScroll, { capture: true });
			clearTimeout(this.scrollTimer);
		},

		send: function () {
			if (!this.ready || !this.frame || !this.frame.contentWindow) return;
			const { entry, getAsset } = this.props;
			this.frame.contentWindow.postMessage(
				{
					type: MESSAGE,
					kind,
					slug: entry.get('slug'),
					data: withAssetUrls(entry.get('data').toJS(), getAsset)
				},
				location.origin
			);
		},

		render: function () {
			return h('iframe', {
				ref: (element) => {
					this.frame = element;
				},
				src: PREVIEW_URL,
				title: 'Page preview',
				onLoad: () => {
					this.ready = true;
					this.send();
				},
				style: {
					position: 'fixed',
					inset: 0,
					width: '100%',
					height: '100%',
					border: 0,
					background: '#fff'
				}
			});
		}
	});

CMS.registerPreviewTemplate('essays', sitePreview('essay'));
CMS.registerPreviewTemplate('about', sitePreview('page'));
CMS.registerPreviewTemplate('homepage', sitePreview('home'));
CMS.registerPreviewTemplate('site', sitePreview('site'));
