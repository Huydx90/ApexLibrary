/**
 * ApexGrid v2.0 — index.js
 * Entry point: re-exports everything as a unified namespace.
 *
 * Usage (ES module):
 *   import { ApexGrid, ApexForm, Toast, QueryBuilder,
 *            ExcelExporter, AIParser, ChartPanel, ColumnChooser,
 *            MasterDetail, ContextMenu } from './apexgrid-v2/index.js';
 */

// ── Core ──────────────────────────────────────────────────────
export { DataSource }                                     from './core/DataSource.js';
export { CustomStore }                                    from './core/CustomStore.js';
export { TypeSystem, FieldTypes }                         from './core/TypeSystem.js';
export { StateManager }                                   from './core/StateManager.js';
export { ValidationEngine }                               from './core/ValidationEngine.js';

// ── UI ────────────────────────────────────────────────────────
export { ApexGrid }                                       from './ui/ApexGrid.js';
export { TreeList }                                       from './ui/TreeList.js';
export { ApexForm }                                       from './ui/ApexForm.js';
export { ApexPopup }                                      from './ui/ApexPopup.js';
export { ApexTabPanel }                                   from './ui/ApexTabPanel.js';
export { QueryBuilder }                                   from './ui/QueryBuilder.js';
export { VirtualScroll }                                  from './ui/VirtualScroll.js';
export { Toast, ConfirmDialog, ProgressBar, Tooltip, Badge } from './ui/NotificationManager.js';
export { ContextMenu }                                    from './ui/ContextMenu.js';
export { ExcelExporter }                                  from './ui/ExcelExporter.js';
export { AIParser, AISearchBar }                          from './ui/AIParser.js';
export { ChartPanel, Sparkline, DonutChart, MiniBarChart }from './ui/ChartPanel.js';
export { ColumnChooser }                                  from './ui/ColumnChooser.js';
export { MasterDetail }                                   from './ui/MasterDetail.js';
export { Lookup }                                         from './ui/Lookup.js';
export { ValidationSummary }                              from './ui/ValidationSummary.js';
export { ScrollView }                                     from './ui/ScrollView.js';
export { ApexChart }                                      from './ui/ApexChart.js';
export { CircularGauge, LinearGauge, BarGauge }           from './ui/ApexGauge.js';
export { ApexMap }                                        from './ui/ApexMap.js';

// ── Editors ───────────────────────────────────────────────────
export { BaseEditor, TextBox, NumberBox, ComboBox, AutoComplete, TagBox } from './editors/Editors.js';
export { DateBox, CheckBox, Switch, MultiSwitch, TextArea, RadioGroup } from './editors/FormEditors.js';
export { RangeSlider }                                    from './editors/RangeSlider.js';
export { DropDownBox }                                    from './editors/DropDownBox.js';

export const version = '2.0.0';
