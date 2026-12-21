/**
 * CSV Export utility for recording nodes (Scope, Spectrum)
 */

import { get } from 'svelte/store';
import type { RawPlotData } from '$lib/plotting';
import { simulationState } from '$lib/pyodide/bridge';
import { downloadCsv } from './download';

/** Characters that are invalid in filenames */
const INVALID_FILENAME_CHARS = /[/\\:*?"<>|]/g;

/** Sanitize filename by removing invalid characters */
function sanitizeFilename(name: string): string {
	return name.replace(INVALID_FILENAME_CHARS, '').trim() || 'export';
}

function escapeCsvHeader(header: string): string {
	return /[,"\r\n]/.test(header) ? `"${header.replaceAll('"', '""')}"` : header;
}

function generateRecordingCsv(data: RawPlotData): string {
	const spectrum = 'frequency' in data;
	const axis = spectrum ? data.frequency : data.time;
	const traces = spectrum ? data.magnitude : data.signals;
	const headers = [spectrum ? 'frequency' : 'time'];
	for (let i = 0; i < traces.length; i++) {
		const label = data.labels?.[i] ?? `port_${i}`;
		headers.push(escapeCsvHeader(spectrum ? `magnitude(${label})` : label));
	}

	const columns = [axis, ...traces];
	const rows = [headers.join(',')];
	for (let i = 0; i < axis.length; i++) {
		rows.push(columns.map(column => column[i]).join(','));
	}

	return rows.join('\n');
}

/**
 * Check if a node has exportable data
 */
export function hasExportableData(nodeId: string, dataSource: 'scope' | 'spectrum'): boolean {
	const state = get(simulationState);
	if (!state.result) return false;

	if (dataSource === 'scope') {
		const data = state.result.scopeData[nodeId];
		return !!(data && data.time.length > 0);
	} else {
		const data = state.result.spectrumData[nodeId];
		return !!(data && data.frequency.length > 0);
	}
}

/**
 * Export scope data to CSV
 */
export function exportScopeData(nodeId: string, nodeName: string): boolean {
	const state = get(simulationState);
	const data = state.result?.scopeData[nodeId];

	if (!data || data.time.length === 0) {
		return false;
	}

	const csv = generateRecordingCsv(data);
	const filename = `${sanitizeFilename(nodeName || 'Scope')}.csv`;
	downloadCsv(csv, filename);
	return true;
}

/**
 * Export spectrum data to CSV
 */
export function exportSpectrumData(nodeId: string, nodeName: string): boolean {
	const state = get(simulationState);
	const data = state.result?.spectrumData[nodeId];

	if (!data || data.frequency.length === 0) {
		return false;
	}

	const csv = generateRecordingCsv(data);
	const filename = `${sanitizeFilename(nodeName || 'Spectrum')}.csv`;
	downloadCsv(csv, filename);
	return true;
}

/**
 * Export recording node data to CSV based on type
 */
export function exportRecordingData(
	nodeId: string,
	nodeName: string,
	nodeType: string
): boolean {
	if (nodeType === 'Scope') {
		return exportScopeData(nodeId, nodeName);
	} else if (nodeType === 'Spectrum') {
		return exportSpectrumData(nodeId, nodeName);
	}
	return false;
}
