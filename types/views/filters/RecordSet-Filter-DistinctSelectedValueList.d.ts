export = ViewRecordSetSUBSETFilterDistinctSelectedValueList;
declare class ViewRecordSetSUBSETFilterDistinctSelectedValueList extends ViewRecordSetSUBSETFilterBase {
    /**
     * The display text for one option value: the clause's `OptionLabels` entry for it, else the value itself.
     *
     * @param {Record<string, any>} pClause - The clause (or clause descriptor) carrying `OptionLabels`.
     * @param {any} pValue - The raw option value.
     * @return {string}
     */
    static optionText(pClause: Record<string, any>, pValue: any): string;
    /**
     * The ordered raw option values for a clause: the static `Options` list when configured,
     * else the provider's cached distinct values, with any selected values missing from the
     * list unioned onto the end. A selected value that came with a link can have look-alikes
     * in it, see linkedText(): it is the option that it looks like.
     *
     * @param {Record<string, any>} pClause
     * @param {Record<string, any>} pProvider - The recordset provider (`RSP-Provider-<RecordSet>`).
     * @return {Array<any>}
     */
    _optionValues(pClause: Record<string, any>, pProvider: Record<string, any>): Array<any>;
    /**
     * This clause's static `DistinctFilter` narrowed by the current selection of every field named
     * in `CascadeFrom` — the same rule the quick-filter bar applies, so the drawer control and the
     * quick control always offer the same option list for a field. A parent with nothing selected
     * narrows nothing.
     *
     * @param {Record<string, any>} pClause @param {Record<string, any>} pProvider
     * @return {string} The FoxHound filter stanza chain, or '' for no filter.
     */
    _resolveDistinctFilter(pClause: Record<string, any>, pProvider: Record<string, any>): string;
    /**
     * The provider cache key for this clause's distinct values. The resolved filter is part of the
     * key, so each parent selection caches on its own and going back to a previous one is instant.
     *
     * @param {Record<string, any>} pClause @param {Record<string, any>} pProvider
     * @return {string}
     */
    _distinctCacheKey(pClause: Record<string, any>, pProvider: Record<string, any>): string;
    /**
     * Map the option values to render rows ({ Text, OptionIndex, CheckedAttribute }).
     *
     * @param {Record<string, any>} pClause
     * @param {Record<string, any>} pProvider
     * @return {Array<{ Text: string, OptionIndex: number, CheckedAttribute: string }>}
     */
    _composeOptionList(pClause: Record<string, any>, pProvider: Record<string, any>): Array<{
        Text: string;
        OptionIndex: number;
        CheckedAttribute: string;
    }>;
    /**
     * Toggle an option's membership in the live clause's `Values` by option index. Staging
     * only — the search fires on Apply / Search, not here.
     *
     * @param {Event} pEvent
     * @param {string} pClauseInformaryAddress
     * @param {string} pClauseHash
     * @param {number} pOptionIndex
     */
    toggleOption(pEvent: Event, pClauseInformaryAddress: string, pClauseHash: string, pOptionIndex: number): void;
    /**
     * Re-render this clause's container (the checkbox list repaints on toggle / fetch resolve).
     *
     * @param {string} pClauseInformaryAddress
     * @param {string} pClauseHash
     */
    _reRenderClause(pClauseInformaryAddress: string, pClauseHash: string): void;
}
declare namespace ViewRecordSetSUBSETFilterDistinctSelectedValueList {
    export { default_configuration };
}
import ViewRecordSetSUBSETFilterBase = require("./RecordSet-Filter-Base");
declare const default_configuration: Record<string, any> & {
    ViewIdentifier: string;
    CSS: string;
    Templates: {
        Hash: string;
        Template: string;
    }[];
};
//# sourceMappingURL=RecordSet-Filter-DistinctSelectedValueList.d.ts.map