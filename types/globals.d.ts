// Ambient declarations for non-typed imports.

declare module "*.css";

// frappe-gantt ships no type definitions — declare the minimal surface we use.
declare module "frappe-gantt" {
  export interface FrappeTask {
    id: string;
    name: string;
    start: string;
    end: string;
    progress?: number;
    dependencies?: string | string[];
    custom_class?: string;
    color?: string;
    color_progress?: string;
  }

  export interface FrappeViewMode {
    name: string;
    padding?: string;
    step?: string;
    column_width?: number;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [key: string]: any;
  }

  export interface FrappeOptions {
    view_mode?: string | FrappeViewMode;
    // frappe resolves bare names (e.g. "Week") against its built-ins, so the
    // list may mix string names and full mode objects.
    view_modes?: (string | FrappeViewMode)[];
    view_mode_select?: boolean;
    language?: string;
    bar_height?: number;
    padding?: number;
    column_width?: number;
    readonly?: boolean;
    readonly_dates?: boolean;
    readonly_progress?: boolean;
    infinite_padding?: boolean;
    today_button?: boolean;
    scroll_to?: string;
    lines?: "none" | "vertical" | "horizontal" | "both";
    popup_on?: "click" | "hover";
    popup?: (...args: unknown[]) => unknown;
    on_click?: (task: FrappeTask) => void;
    on_date_change?: (task: FrappeTask, start: Date, end: Date) => void;
    on_date_click?: (date: Date) => void;
    on_progress_change?: (task: FrappeTask, progress: number) => void;
    on_view_change?: (mode: FrappeViewMode) => void;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [key: string]: any;
  }

  export default class Gantt {
    // Built-in view-mode definitions (HOUR, DAY, WEEK, MONTH, YEAR, …), keyed by
    // upper-case name. We clone WEEK/YEAR from here to relabel them.
    static VIEW_MODE: Record<string, FrappeViewMode>;
    constructor(
      wrapper: HTMLElement | string,
      tasks: FrappeTask[],
      options?: FrappeOptions,
    );
    refresh(tasks: FrappeTask[]): void;
    change_view_mode(mode?: string | FrappeViewMode, maintain_pos?: boolean): void;
    update_task(id: string, newDetails: Partial<FrappeTask>): void;
    scroll_current(): void;
  }
}
