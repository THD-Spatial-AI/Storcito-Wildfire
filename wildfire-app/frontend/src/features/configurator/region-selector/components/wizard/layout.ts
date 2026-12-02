/** map-step panel width */
const MAP_STEP_PANEL_WIDTH = 360;
/** narrower on touch */
const MAP_STEP_PANEL_WIDTH_TOUCH = 296;

/** width per device */
export const mapStepPanelWidth = (): number =>
	globalThis.matchMedia?.("(pointer: coarse)").matches ? MAP_STEP_PANEL_WIDTH_TOUCH : MAP_STEP_PANEL_WIDTH;
