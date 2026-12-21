/**
 * CSV Export utility for recording nodes (Scope, Spectrum)
 */

import { get } from 'svelte/store';
import type { RawPlotData } from '$lib/plotting/core/types';
import { recordingColumns } from '$lib/plotting/core/utils';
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
	const { axisName, axis, traces } = recordingColumns(data);
	const headers = [axisName];
	for (let i = 0; i < traces.length; i++) {
		const label = data.labels?.[i] ?? `port_${i}`;
		headers.push(escapeCsvHeader(axisName === 'frequency' ? `magnitude(${label})` : label));
	}

	const columns = [axis, ...traces];
	const rows = [headers.join(',')];
	for (let i = 0; i < axis.length; i++) {
		rows.push(columns.map((column) => column[i]).join(','));
	}

	return rows.join('\n');
}

export function exportableRecording(
	nodeId: string,
	nodeType: string,
	result = get(simulationState).result
): RawPlotData | undefined {
	if (!result) return;
	const data = nodeType === 'Scope' ? result.scopeData[nodeId]
		: nodeType === 'Spectrum' ? result.spectrumData[nodeId] : undefined;
	if (data && recordingColumns(data).axis.length) return data;
}

export function exportRecordingData(
	nodeId: string,
	nodeName: string,
	nodeType: string
): boolean {
	const data = exportableRecording(nodeId, nodeType);
	if (!data) return false;

	const filename = `${sanitizeFilename(nodeName || nodeType)}.csv`;
	downloadCsv(generateRecordingCsv(data), filename);
	return true;
}
