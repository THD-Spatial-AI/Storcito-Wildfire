import { useEffect, useMemo, type FC } from "react";
import { parseDate, type DateValue } from "@internationalized/date";
import { I18nProvider } from "react-aria-components";
import { AlertCircle, CalendarRange, Check, CheckCircle2, Clock, Loader2, Sun } from "lucide-react";
import { RangeCalendar } from "@/components/ui/calendar-rac";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { formatPeriod, inPeriods, usePeriodScope } from "@/features/area-access";
import type { CalculationMode } from "@/features/configurator/types/area-select";
import { daysBetween } from "@/features/configurator/hooks/area-select/useAreaSelectState";

import type { ConfiguratorContext } from "./types";
import { ModeTabs, type ModeOption } from "../area";

const MODES: ModeOption<CalculationMode>[] = [
    { id: "dynamic", icon: CalendarRange, key: "configurator.date.modeDynamic", label: "Date range" },
    { id: "static", icon: Sun, key: "configurator.date.modeStatic", label: "Hottest day" },
];

const Notice: FC<{ text: string }> = ({ text }) => (
    <p className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {text}
    </p>
);

type Translate = ReturnType<typeof useTranslation>["t"];

// status line text
const statusText = (
    t: Translate,
    valid: boolean,
    isStatic: boolean,
    fromDate: string,
    dayCount: number,
    allReady: boolean,
): string | null => {
    if (!valid) return null;
    if (isStatic) {
        return t("configurator.date.staticShort", {
            year: fromDate.slice(0, 4),
            defaultValue: "hottest day of {{year}} · calculated for your area, can take 20 min or more",
        });
    }
    if (dayCount > 1 && allReady) {
        return t("configurator.date.rangeReadyShort", {
            count: dayCount,
            defaultValue: "{{count}} days · maps ready, opens in about a minute",
        });
    }
    if (dayCount > 1) {
        return t("configurator.date.rangeShort", {
            count: dayCount,
            defaultValue: "{{count}} days, each with its own weather · calculated for your area, can take 20 min or more",
        });
    }
    return allReady
        ? t("configurator.date.readyShort", "map ready, opens straight away")
        : t("configurator.date.onDemandShort", "calculated for your area, can take 20 min or more");
};

export const LayerDateSelect: FC<{ ctx: ConfiguratorContext }> = ({ ctx }) => {
    const { t, i18n } = useTranslation();
    const { state, actions } = ctx;
    const locale = i18n?.language ?? "en";
    const longDay = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString(locale, { dateStyle: "long" });

    // user date limits
    const periodScope = usePeriodScope();
    const limits = periodScope.periods;
    const allowedDay = useMemo(() => (day: string) => !limits || inPeriods(day, limits), [limits]);
    const sorted = useMemo(() => [...state.availableDates].filter(allowedDay).sort(), [state.availableDates, allowedDay]);
    const available = useMemo(() => new Set(sorted), [sorted]);
    const ready = useMemo(() => new Set(state.availablePrecomputedDates), [state.availablePrecomputedDates]);
    const hottest = useMemo(
        () => [...state.availableStaticDates].filter(allowedDay).sort().reverse(),
        [state.availableStaticDates, allowedDay],
    );

    const first = sorted.at(0);
    const last = sorted.at(-1);
    const bounds = useMemo(
        () => (first && last ? { min: parseDate(first), max: parseDate(last) } : null),
        [first, last],
    );
    const isStatic = state.calculationMode === "static";
    const range = useMemo(
        () =>
            !isStatic && state.dateSelectionValid
                ? { start: parseDate(state.fromDate), end: parseDate(state.toDate) }
                : null,
        [isStatic, state.dateSelectionValid, state.fromDate, state.toDate],
    );

    const selectRange = (next: { start: DateValue; end: DateValue } | null) => {
        if (!next) return;
        const start = next.start.toString();
        const end = next.end.toString();
        // days without gaps
        if (!daysBetween(start, end).every((day) => available.has(day))) return;
        actions.handleUpdateRange({ start: parseDate(start), end: parseDate(end) });
    };

    const selectHottest = (day: string) => {
        const date = parseDate(day);
        actions.handleUpdateRange({ start: date, end: date });
    };

    // move default inside
    const selectionOutside =
        !!limits && state.dateSelectionValid && !daysBetween(state.fromDate, state.toDate).every(allowedDay);
    const fallbackDay = isStatic ? hottest.at(0) : last;
    useEffect(() => {
        if (!selectionOutside || !fallbackDay) return;
        const date = parseDate(fallbackDay);
        actions.handleUpdateRange({ start: date, end: date });
        // only on change
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectionOutside, fallbackDay]);

    if (state.isLoadingDates || !periodScope.ready) {
        return (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {t("configurator.date.loading", "Loading available dates…")}
            </p>
        );
    }

    const dayCount = state.dateSelectionValid ? daysBetween(state.fromDate, state.toDate).length : 0;
    // every picked day
    const allReady =
        !isStatic && dayCount > 0 && daysBetween(state.fromDate, state.toDate).every((day) => ready.has(day));
    const status = statusText(t, state.dateSelectionValid, isStatic, state.fromDate, dayCount, allReady);
    const period =
        state.fromDate === state.toDate ? longDay(state.fromDate) : `${longDay(state.fromDate)} – ${longDay(state.toDate)}`;

    return (
        <div data-tour="date-range" className="space-y-2.5">
            {limits && (
                <p className="flex items-start gap-1.5 rounded-lg bg-muted/60 px-2.5 py-2 text-[11px] leading-snug text-foreground">
                    <CalendarRange className="mt-px h-3 w-3 shrink-0 text-muted-foreground" />
                    <span>
                        {t("periodAccess.limitNotice", {
                            periods: limits.map((p) => formatPeriod(p, locale)).join(", "),
                            defaultValue: "You can model dates in: {{periods}}.",
                        })}
                    </span>
                </p>
            )}
            <ModeTabs modes={MODES} value={state.calculationMode} onChange={actions.setCalculationMode} />

            {isStatic ? (
                <>
                    <p className="text-[11px] leading-snug text-muted-foreground">
                        {t("configurator.date.staticHint", "Worst-case weather: the hottest day of each year with data.")}
                    </p>
                    {hottest.length === 0 ? (
                        <Notice text={t("configurator.date.staticEmpty", "No hottest day is available yet.")} />
                    ) : (
                        <div className="space-y-1">
                            {hottest.map((day) => {
                                const selected = state.fromDate === day && state.toDate === day;
                                return (
                                    <button
                                        key={day}
                                        type="button"
                                        onClick={() => selectHottest(day)}
                                        className={cn(
                                            "flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors duration-150",
                                            selected
                                                ? "border-foreground/30 bg-muted"
                                                : "border-border hover:border-muted-foreground/40 hover:bg-muted/50",
                                        )}
                                    >
                                        <Sun className="h-4 w-4 shrink-0 text-muted-foreground" />
                                        <span className="min-w-0 flex-1">
                                            <span className="block font-medium text-foreground">{longDay(day)}</span>
                                            <span className="block text-[11px] text-muted-foreground">
                                                {t("configurator.date.hottestOf", {
                                                    year: day.slice(0, 4),
                                                    defaultValue: "Hottest day of {{year}}",
                                                })}
                                            </span>
                                        </span>
                                        {selected && <Check className="h-4 w-4 shrink-0 text-foreground" />}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </>
            ) : bounds ? (
                <>
                    <I18nProvider locale={locale}>
                        <RangeCalendar
                            aria-label={t("configurator.date.calendarLabel", "Assessment date")}
                            className="w-full [&_table]:w-full"
                            value={range}
                            onChange={selectRange}
                            minValue={bounds.min}
                            maxValue={bounds.max}
                            minYear={bounds.min.year}
                            maxYear={bounds.max.year}
                            allowsNonContiguousRanges={false}
                            isDateUnavailable={(day) => !available.has(day.toString())}
                            isDateMarked={(day) => ready.has(day.toString())}
                        />
                    </I18nProvider>
                    <p className="text-[11px] leading-snug text-muted-foreground">
                        {t("configurator.date.rangeHint", "Click the first and last day. Click one day twice for a single day.")}
                    </p>
                    <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span aria-hidden className="size-1.5 rounded-full bg-foreground/60" />
                        {t("configurator.date.legendReady", "Map ready")}
                    </p>
                </>
            ) : (
                <Notice text={t("configurator.date.emptySeason", "No fire-season day has data yet. Please check back later.")} />
            )}

            {status && (
                <p
                    className="md-fade-in flex items-start gap-1.5 text-[11px] leading-snug text-muted-foreground"
                >
                    {allReady ? (
                        <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" />
                    ) : (
                        <Clock className="mt-px h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>
                        <span className="font-medium text-foreground">{period}</span>
                        {" · "}
                        {status}
                    </span>
                </p>
            )}
        </div>
    );
};
