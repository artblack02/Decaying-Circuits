import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  PluginConfig,
  QLinkBank,
  TouchWidget,
  TouchWidgetType,
} from '../types/plugin';
import {
  denormalizeValue,
  formatParamValue,
  normalizeValue,
  RotaryKnob,
} from './RotaryKnob';

interface TouchUiDesignerViewProps {
  config: PluginConfig;
  onParamChange: (paramId: string, nextValue: number) => void;
  onUpdateWidgets: (widgets: TouchWidget[]) => void;
  onAssignQLink: (bank: QLinkBank, slot: 0 | 1 | 2 | 3, parameterId: string | null) => void;
  onUpdateThemeAccent: (accent: string) => void;
}

const ACCENT_SWATCHES = ['#E12D39', '#F59E0B', '#10B981', '#38BDF8', '#F2F4F8'];
const BANKS: QLinkBank[] = ['A', 'B', 'C', 'D'];

export const TouchUiDesignerView: React.FC<TouchUiDesignerViewProps> = ({
  config,
  onParamChange,
  onUpdateWidgets,
  onAssignQLink,
  onUpdateThemeAccent,
}) => {
  const [activePage, setActivePage] = useState<1 | 2>(1);
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(
    config.widgets[0]?.id ?? null
  );

  const pageWidgets = config.widgets.filter((w) => w.page === activePage);
  const selectedWidget =
    config.widgets.find((w) => w.id === selectedWidgetId) ?? pageWidgets[0] ?? null;

  const updateSelectedWidget = (patch: Partial<TouchWidget>) => {
    if (!selectedWidget) return;
    onUpdateWidgets(
      config.widgets.map((w) => (w.id === selectedWidget.id ? { ...w, ...patch } : w))
    );
  };

  const handleAddWidget = (type: TouchWidgetType) => {
    const firstParam = config.parameters[0];
    if (!firstParam) return;
    const secondParam = config.parameters[1] ?? firstParam;
    const id = `w_${Date.now().toString(36)}`;
    const newWidget: TouchWidget = {
      id,
      type,
      label: firstParam.shortName,
      parameterId: firstParam.id,
      ...(type === 'xypad' ? { secondaryParameterId: secondParam.id } : {}),
      page: activePage,
      x: 0,
      y: 4,
      w: type === 'xypad' ? 4 : type === 'selector' ? 4 : 2,
      h: type === 'xypad' || type === 'fader' ? 2 : 2,
      accentColor: config.uiTheme.accent,
    };
    onUpdateWidgets([...config.widgets, newWidget]);
    setSelectedWidgetId(id);
  };

  const handleDeleteWidget = (id: string) => {
    onUpdateWidgets(config.widgets.filter((w) => w.id !== id));
    if (selectedWidgetId === id) setSelectedWidgetId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222630] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F2F4F8]">
            MPC 7-Inch Touchscreen & Q-Link Designer
          </h1>
          <p className="text-sm text-[#8D95A5] mt-1">
            Interactive 1280×800 declarative layout preview. Drag any control to audition live audio and edit <span className="font-mono text-[#D5DAE3]">layout.json</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#8D95A5] mr-1">Add Widget:</span>
          {(['knob', 'fader', 'xypad', 'selector', 'toggle'] as TouchWidgetType[]).map(
            (type) => (
              <button
                key={type}
                type="button"
                onClick={() => handleAddWidget(type)}
                className="inline-flex items-center gap-1 rounded border border-[#2A2F3B] bg-[#14161B] px-2.5 py-1.5 text-xs font-medium text-[#D5DAE3] hover:bg-[#1E222B] transition-colors capitalize"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>{type === 'xypad' ? 'XY Pad' : type}</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Main Split: 7" Touchscreen Simulator + Selected Widget Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* MPC 7-inch Multi-Touch Screen Simulator */}
        <div className="lg:col-span-8 rounded-xl border border-[#2A2F3B] bg-[#090A0D] p-4 space-y-3">
          {/* Simulated MPC OS Plugin Header Bar */}
          <div className="flex items-center justify-between rounded-md border border-[#222630] bg-[#13161D] px-4 py-2.5">
            <div className="flex items-center gap-3">
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: config.uiTheme.accent }}
                aria-hidden="true"
              />
              <span className="font-display text-sm font-bold tracking-wide text-[#F2F4F8] uppercase">
                {config.metadata.name}
              </span>
              <span className="font-mono text-[11px] text-[#7D8596]">
                {config.metadata.vendor}
              </span>
            </div>

            <div className="flex items-center gap-1 rounded bg-[#0C0D10] p-0.5 border border-[#242832]">
              <button
                type="button"
                onClick={() => setActivePage(1)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                  activePage === 1
                    ? 'bg-[#252A35] text-[#F2F4F8]'
                    : 'text-[#8D95A5] hover:text-[#D5DAE3]'
                }`}
              >
                Page 1: Main
              </button>
              <button
                type="button"
                onClick={() => setActivePage(2)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                  activePage === 2
                    ? 'bg-[#252A35] text-[#F2F4F8]'
                    : 'text-[#8D95A5] hover:text-[#D5DAE3]'
                }`}
              >
                Page 2: Mod & Space
              </button>
            </div>
          </div>

          {/* 12x6 Declarative Grid Canvas */}
          <div
            className="grid grid-cols-12 gap-2.5 rounded-lg border border-[#222630] p-3 min-h-[420px]"
            style={{
              backgroundColor: config.uiTheme.background,
              gridTemplateRows: 'repeat(6, minmax(60px, 1fr))',
            }}
          >
            {pageWidgets.length === 0 ? (
              <div className="col-span-12 row-span-6 flex flex-col items-center justify-center text-center gap-2 text-[#7D8596]">
                <p className="text-sm font-medium text-[#D5DAE3]">
                  No widgets placed on Page {activePage}
                </p>
                <p className="text-xs">
                  Use the Add Widget buttons above to place touchscreen controls.
                </p>
              </div>
            ) : (
              pageWidgets.map((widget) => {
                const param = config.parameters.find((p) => p.id === widget.parameterId);
                const paramY = widget.secondaryParameterId
                  ? config.parameters.find((p) => p.id === widget.secondaryParameterId)
                  : undefined;
                const isSelected = selectedWidget?.id === widget.id;

                return (
                  <div
                    key={widget.id}
                    onClick={() => setSelectedWidgetId(widget.id)}
                    style={{
                      gridColumn: `${widget.x + 1} / span ${Math.min(12 - widget.x, widget.w)}`,
                      gridRow: `${widget.y + 1} / span ${Math.min(6 - widget.y, widget.h)}`,
                      backgroundColor: config.uiTheme.panel,
                    }}
                    className={`relative flex flex-col justify-between rounded-md border p-2.5 cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-[#F2F4F8] ring-1 ring-[#F2F4F8]/40'
                        : 'border-[#272B36] hover:border-[#3D4354]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-[#E4E7EE] truncate">
                        {widget.label}
                      </span>
                      <span className="font-mono text-[10px] text-[#7D8596]">
                        {widget.type.toUpperCase()}
                      </span>
                    </div>

                    {param && widget.type === 'knob' && (
                      <div className="flex flex-1 items-center justify-center py-1">
                        <RotaryKnob
                          label=""
                          value={param.value}
                          min={param.min}
                          max={param.max}
                          defaultValue={param.defaultValue}
                          unit={param.unit}
                          curve={param.curve}
                          step={param.step}
                          options={param.options}
                          accentColor={widget.accentColor}
                          size="sm"
                          onChange={(val) => onParamChange(param.id, val)}
                        />
                      </div>
                    )}

                    {param && widget.type === 'fader' && (
                      <div className="flex flex-1 flex-col items-center justify-center gap-2 py-2">
                        <input
                          type="range"
                          aria-label={widget.label}
                          min={0}
                          max={1000}
                          value={Math.round(
                            normalizeValue(param.value, param.min, param.max, param.curve) *
                              1000
                          )}
                          onChange={(e) => {
                            const next = denormalizeValue(
                              Number(e.target.value) / 1000,
                              param.min,
                              param.max,
                              param.curve,
                              param.step
                            );
                            onParamChange(param.id, next);
                          }}
                          style={{ accentColor: widget.accentColor }}
                          className="w-full cursor-pointer"
                        />
                        <span className="font-mono text-[11px] text-[#D5DAE3] tabular-nums">
                          {formatParamValue(
                            param.value,
                            param.unit,
                            param.options,
                            param.step
                          )}
                        </span>
                      </div>
                    )}

                    {param && widget.type === 'xypad' && (
                      <div
                        className="relative flex-1 mt-1.5 rounded border border-[#2A2F3B] bg-[#0B0D11] overflow-hidden cursor-crosshair touch-none"
                        onPointerDown={(e) => {
                          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                          const rect = e.currentTarget.getBoundingClientRect();
                          const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                          const ny = Math.min(1, Math.max(0, 1 - (e.clientY - rect.top) / rect.height));
                          onParamChange(
                            param.id,
                            denormalizeValue(nx, param.min, param.max, param.curve, param.step)
                          );
                          if (paramY) {
                            onParamChange(
                              paramY.id,
                              denormalizeValue(ny, paramY.min, paramY.max, paramY.curve, paramY.step)
                            );
                          }
                        }}
                        onPointerMove={(e) => {
                          if (e.buttons !== 1) return;
                          const rect = e.currentTarget.getBoundingClientRect();
                          const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                          const ny = Math.min(1, Math.max(0, 1 - (e.clientY - rect.top) / rect.height));
                          onParamChange(
                            param.id,
                            denormalizeValue(nx, param.min, param.max, param.curve, param.step)
                          );
                          if (paramY) {
                            onParamChange(
                              paramY.id,
                              denormalizeValue(ny, paramY.min, paramY.max, paramY.curve, paramY.step)
                            );
                          }
                        }}
                      >
                        <div className="absolute inset-0 grid grid-cols-4 grid-rows-4 pointer-events-none">
                          {Array.from({ length: 16 }).map((_, i) => (
                            <div key={i} className="border-r border-b border-white/[0.03]" />
                          ))}
                        </div>
                        {(() => {
                          const px = normalizeValue(param.value, param.min, param.max, param.curve) * 100;
                          const py = paramY
                            ? (1 - normalizeValue(paramY.value, paramY.min, paramY.max, paramY.curve)) * 100
                            : 50;
                          return (
                            <>
                              <div
                                className="absolute top-0 bottom-0 w-px opacity-45 pointer-events-none"
                                style={{ left: `${px}%`, backgroundColor: widget.accentColor }}
                              />
                              <div
                                className="absolute left-0 right-0 h-px opacity-45 pointer-events-none"
                                style={{ top: `${py}%`, backgroundColor: widget.accentColor }}
                              />
                              <div
                                className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow pointer-events-none"
                                style={{
                                  left: `${px}%`,
                                  top: `${py}%`,
                                  backgroundColor: widget.accentColor,
                                }}
                              />
                            </>
                          );
                        })()}
                      </div>
                    )}

                    {param && widget.type === 'selector' && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {(param.options ?? ['Low', 'Mid', 'High']).map((opt, idx) => {
                          const active = Math.round(param.value) === idx;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onParamChange(param.id, idx);
                              }}
                              style={active ? { backgroundColor: widget.accentColor } : undefined}
                              className={`flex-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                                active
                                  ? 'text-white'
                                  : 'bg-[#101216] text-[#8D95A5] hover:text-[#F2F4F8]'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {param && widget.type === 'toggle' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onParamChange(param.id, param.value >= 0.5 ? 0 : 1);
                        }}
                        style={
                          param.value >= 0.5
                            ? { backgroundColor: widget.accentColor, borderColor: widget.accentColor }
                            : undefined
                        }
                        className={`mt-2 w-full rounded border py-2 text-xs font-semibold transition-colors ${
                          param.value >= 0.5
                            ? 'text-white'
                            : 'border-[#2E3442] bg-[#101216] text-[#8D95A5]'
                        }`}
                      >
                        {param.value >= 0.5 ? 'ON / ENGAGED' : 'OFF'}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Widget Properties Inspector */}
        <aside className="lg:col-span-4 rounded-lg border border-[#242832] bg-[#14161B] p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-[#222630] pb-3">
            <h2 className="text-sm font-semibold text-[#F2F4F8]">
              Widget Inspector
            </h2>
            <div className="flex items-center gap-1.5">
              {ACCENT_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Set plugin accent ${swatch}`}
                  onClick={() => onUpdateThemeAccent(swatch)}
                  className={`h-4 w-4 rounded-full border ${
                    config.uiTheme.accent === swatch
                      ? 'border-white scale-110'
                      : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>

          {selectedWidget ? (
            <div className="space-y-3.5">
              <label className="block space-y-1">
                <span className="text-xs text-[#8D95A5]">Widget Label</span>
                <input
                  type="text"
                  value={selectedWidget.label}
                  onChange={(e) => updateSelectedWidget({ label: e.target.value })}
                  className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2.5 py-1.5 text-xs text-[#F2F4F8] focus:border-[#E12D39] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-[#8D95A5]">
                  {selectedWidget.type === 'xypad' ? 'X-Axis Parameter' : 'Bound Parameter'}
                </span>
                <select
                  value={selectedWidget.parameterId}
                  onChange={(e) =>
                    updateSelectedWidget({ parameterId: e.target.value })
                  }
                  className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2.5 py-1.5 text-xs text-[#F2F4F8] focus:border-[#E12D39] focus:outline-none"
                >
                  {config.parameters.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.id})
                    </option>
                  ))}
                </select>
              </label>

              {selectedWidget.type === 'xypad' && (
                <label className="block space-y-1">
                  <span className="text-xs text-[#8D95A5]">Y-Axis Parameter</span>
                  <select
                    value={selectedWidget.secondaryParameterId ?? ''}
                    onChange={(e) =>
                      updateSelectedWidget({ secondaryParameterId: e.target.value })
                    }
                    className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2.5 py-1.5 text-xs text-[#F2F4F8] focus:border-[#E12D39] focus:outline-none"
                  >
                    {config.parameters.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.id})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="grid grid-cols-4 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8D95A5]">Col X</span>
                  <input
                    type="number"
                    min={0}
                    max={11}
                    value={selectedWidget.x}
                    onChange={(e) =>
                      updateSelectedWidget({
                        x: Math.min(11, Math.max(0, Number(e.target.value))),
                      })
                    }
                    className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2 py-1 font-mono text-xs text-[#F2F4F8]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8D95A5]">Row Y</span>
                  <input
                    type="number"
                    min={0}
                    max={5}
                    value={selectedWidget.y}
                    onChange={(e) =>
                      updateSelectedWidget({
                        y: Math.min(5, Math.max(0, Number(e.target.value))),
                      })
                    }
                    className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2 py-1 font-mono text-xs text-[#F2F4F8]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8D95A5]">Span W</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={selectedWidget.w}
                    onChange={(e) =>
                      updateSelectedWidget({
                        w: Math.min(12, Math.max(1, Number(e.target.value))),
                      })
                    }
                    className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2 py-1 font-mono text-xs text-[#F2F4F8]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8D95A5]">Span H</span>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={selectedWidget.h}
                    onChange={(e) =>
                      updateSelectedWidget({
                        h: Math.min(6, Math.max(1, Number(e.target.value))),
                      })
                    }
                    className="w-full rounded border border-[#282D39] bg-[#0C0D10] px-2 py-1 font-mono text-xs text-[#F2F4F8]"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-[#8D95A5]">Widget Accent</span>
                <div className="flex items-center gap-2">
                  {ACCENT_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => updateSelectedWidget({ accentColor: swatch })}
                      className={`h-5 w-5 rounded border ${
                        selectedWidget.accentColor === swatch
                          ? 'border-white'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleDeleteWidget(selectedWidget.id)}
                className="inline-flex items-center justify-center gap-1.5 w-full rounded border border-[#3A2226] bg-[#241417] px-3 py-2 text-xs font-medium text-[#F48A91] hover:bg-[#33191D] transition-colors mt-2"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Remove Selected Widget</span>
              </button>
            </div>
          ) : (
            <p className="text-xs text-[#8D95A5]">
              Click any widget inside the MPC touchscreen preview to edit its parameter binding and grid bounds.
            </p>
          )}
        </aside>
      </div>

      {/* Q-Link Hardware Bank Assignment Matrix */}
      <section className="rounded-lg border border-[#242832] bg-[#14161B] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222630] pb-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F2F4F8]">
              Q-Link Hardware Bank Matrix (Banks A–D)
            </h2>
            <p className="text-xs text-[#8D95A5]">
              Assign up to 16 hardware Q-Link encoders written directly into <span className="font-mono text-[#D5DAE3]">layout.json</span> and <span className="font-mono text-[#D5DAE3]">PluginEditor.cpp</span>.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {BANKS.map((bank) => (
            <div
              key={bank}
              className="rounded-md border border-[#222630] bg-[#101216] p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between border-b border-[#1D2029] pb-2">
                <span className="font-mono text-xs font-semibold text-[#F2F4F8]">
                  Bank {bank}
                </span>
                <span className="text-[11px] text-[#7D8596]">Knobs 1–4</span>
              </div>

              {([0, 1, 2, 3] as const).map((slot) => {
                const assignment = config.qlinks.find(
                  (q) => q.bank === bank && q.slot === slot
                );
                const selectedParam = config.parameters.find(
                  (p) => p.id === assignment?.parameterId
                );
                return (
                  <label key={slot} className="block space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono text-[#8D95A5]">
                        Q{slot + 1}
                      </span>
                      <span className="font-mono text-[#E12D39]/90">
                        {selectedParam ? selectedParam.shortName : 'UNASSIGNED'}
                      </span>
                    </div>
                    <select
                      value={assignment?.parameterId ?? ''}
                      onChange={(e) =>
                        onAssignQLink(
                          bank,
                          slot,
                          e.target.value ? e.target.value : null
                        )
                      }
                      className="w-full rounded border border-[#262A34] bg-[#161920] px-2 py-1.5 text-xs text-[#D5DAE3] focus:border-[#E12D39] focus:outline-none"
                    >
                      <option value="">-- Unassigned --</option>
                      {config.parameters.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
