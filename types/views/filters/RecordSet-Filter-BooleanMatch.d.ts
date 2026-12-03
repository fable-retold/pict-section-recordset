export = ViewRecordSetSUBSETFilterBooleanMatch;
declare class ViewRecordSetSUBSETFilterBooleanMatch extends ViewRecordSetSUBSETFilterBase {
    /**
     * Stage the Yes/No selection onto the live clause. '' clears the constraint (Any); '1'/'0'
     * set an exact match. Staging only — the search fires on Apply / Search, not here.
     *
     * @param {Event} pEvent
     * @param {string} pClauseInformaryAddress
     * @param {string} pClauseHash
     * @param {string} pValue - '' | '1' | '0'
     */
    selectValue(pEvent: Event, pClauseInformaryAddress: string, pClauseHash: string, pValue: string): void;
}
declare namespace ViewRecordSetSUBSETFilterBooleanMatch {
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
//# sourceMappingURL=RecordSet-Filter-BooleanMatch.d.ts.map