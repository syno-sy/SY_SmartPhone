export function pageSlotId(pageIndex: number, x: number, y: number) {
    return `slot:page:${pageIndex}:${x}:${y}`;
}
export function dockSlotId(x: number) {
    return `slot:dock:${x}:0`;
}
export type ParsedSlot = {
    type: 'page';
    pageIndex: number;
    x: number;
    y: number;
} | {
    type: 'dock';
    x: number;
    y: number;
} | null;
export function parseSlotId(id: string): ParsedSlot {
    if (!id.startsWith('slot:'))
        return null;
    const parts = id.split(':');
    if (parts[1] === 'page') {
        const pageIndex = Number(parts[2]);
        const x = Number(parts[3]);
        const y = Number(parts[4]);
        if ([pageIndex, x, y].some((n) => Number.isNaN(n)))
            return null;
        return { type: 'page', pageIndex, x, y };
    }
    if (parts[1] === 'dock') {
        const x = Number(parts[2]);
        const y = Number(parts[3]);
        if ([x, y].some((n) => Number.isNaN(n)))
            return null;
        return { type: 'dock', x, y };
    }
    return null;
}
