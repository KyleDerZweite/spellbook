import type { SortPredicate } from './cardstation-sort-rule.ts';
import { ValidationError } from './validation.ts';

export interface PhysicalBox {
	id: string;
	name: string;
	condition: SortPredicate[] | null;
}

export interface PhysicalBoxAllocation {
	boxId: string;
	boxName: string;
	quantity: number;
}

/** Invariant: ownedQuantity === unallocatedQuantity + allocatedQuantity. */
export interface EntryPhysicalAllocations {
	entryId: string;
	ownedQuantity: number;
	allocatedQuantity: number;
	unallocatedQuantity: number;
	allocations: PhysicalBoxAllocation[];
}

export interface PhysicalBoxItem {
	entryId: string;
	name: string;
	setCode: string;
	finish: 'nonfoil' | 'foil';
	condition: 'NM' | 'LP' | 'MP' | 'HP' | 'DMG';
	quantity: number;
}

export interface PhysicalBoxContents {
	box: PhysicalBox;
	totalQuantity: number;
	items: PhysicalBoxItem[];
}

/** A null fromBoxId assigns unallocated copies; a null toBoxId unallocates them. */
export interface PhysicalBoxRelocationRequest {
	requestId: string;
	entryId: string;
	fromBoxId?: string | null;
	toBoxId?: string | null;
	quantity: number;
}

export interface PhysicalBoxRelocationAcknowledgement {
	requestId: string;
	entryId: string;
	fromBoxId: string | null;
	toBoxId: string | null;
	quantity: number;
	entry: EntryPhysicalAllocations;
}

export function isPhysicalBoxId(id: string): boolean {
	return /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
}

export function physicalBoxLabelPayload(id: string): string {
	if (!isPhysicalBoxId(id)) throw new ValidationError('Invalid Physical Box ID');
	return `sbx:1:${id}`;
}
