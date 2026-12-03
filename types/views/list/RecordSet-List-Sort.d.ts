/**
 * RecordSet-List-Sort
 *
 * Pure helpers for the OPT-IN sortable-column-header feature of the record set list. Kept free of view/DOM state
 * so the semantics -- which columns are sortable, the current sort parsed from the FoxHound filter string, the
 * click-toggle cycle, and rewriting the filter string -- are unit-testable on their own.
 *
 * Default behavior is unchanged: a column is sortable ONLY when the record set opts in with
 * RecordSetListSortable:true (whole list) or an individual column sets Sortable:true; a column can always opt out
 * with Sortable:false. The sort itself rides the existing FoxHound `FSF~<field>~<ASC|DESC>~0` stanza already
 * carried in the list's filter string, so there is no new transport -- a header click just rewrites that stanza
 * and re-navigates the list route.
 */
export function columnIsSortable(pRecordSetConfiguration: any, pColumn: any): boolean;
export function parseSort(pFilterString: any): {
    Field: string;
    Direction: string;
};
export function toggleSort(pCurrentSort: any, pKey: any): {
    Field: any;
    Direction: string;
};
export function applySort(pFilterString: any, pSort: any): string;
//# sourceMappingURL=RecordSet-List-Sort.d.ts.map