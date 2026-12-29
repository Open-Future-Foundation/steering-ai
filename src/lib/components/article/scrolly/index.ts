import type { Component } from 'svelte';
import GigafactoryFunding from './GigafactoryFunding.svelte';

/** The visuals an editor can pick for a Scroll story. The keys match `visual` in static/admin/config.yml. */
export const visuals: Record<string, Component<{ view?: string }>> = {
	'gigafactory-funding': GigafactoryFunding
};
