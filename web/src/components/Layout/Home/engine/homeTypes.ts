export type AppId = string;
export type RegistryItem = {
    id: AppId;
    title: string;
    icon?: React.ReactNode;
    kind?: 'app' | 'widget';
    defaultSize?: {
        w: number;
        h: number;
    };
};
export type ContainerKey = {
    type: 'dock';
} | {
    type: 'page';
    pageIndex: number;
};
export type Placement = {
    id: AppId;
    kind: 'app' | 'widget';
    container: 'dock' | 'page';
    pageIndex?: number;
    x: number;
    y: number;
    w: number;
    h: number;
};
export type HomeLayoutState = {
    version: 1;
    cols: number;
    rows: number;
    dockCols: number;
    pages: number;
    placements: Placement[];
};
