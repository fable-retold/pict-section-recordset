/*
	What a page takes from its address, in every app, and RecordSetEscapeText for the records that come with it.

	A link can turn filters on and register a record set, and whoever makes the link decides what it says. A filter is more
	than what to look for: it brings its label, the template that shows a chosen record, the input for its value. All of that
	comes from the app's own filters. What to look for can be any text, and it ends up in the page and in the request, whose
	text pict evaluates as a template. So the page has a look-alike in the place of each character that could begin a tag, a
	template or a script, and the request and the address have the text as it was in the link. That is so with the option and
	without it.

	What the API says is as it was before without the option, and so is what somebody types into a filter of the page.
*/

const libBrowserEnv = require('browser-env');

const sinon = require('sinon');
const Chai = require('chai');
const Expect = Chai.expect;

const libPict = require('pict');

const libPictSectionRecordSet = require('../source/Pict-Section-RecordSet.js');
const libRecordProviderBase = require('../source/providers/RecordSet-RecordProvider-Base.js');

class DoNothingApplication extends libPictSectionRecordSet.PictRecordSetApplication
{
	/**
	 * @param {function} fDone - Callback that finishes the test
	 */
	set testDone(fDone)
	{
		this._testDone = fDone;
	}

	onAfterInitialize()
	{
		this._testDone();
		return super.onAfterInitialize();
	}
}

// Text that would become an element, end an attribute, end a string in a script, or call the app from a template.
const HOSTILE_TEXT = '<img src=x onerror=alert(1)> & "Sons" \'n\' \\co {~D:AppData.call()~}';
// What a text to look for has on the page in the place of such a character, when it came with a link: one that looks like it, and an invisible mark
// behind it.
const LT = '\uFF1C\u{E01EF}';
const BRACE = '\uFF5B\u{E01EF}';
const AMP = '\uFF06\u{E01EF}';
const BRACKET = '\uFF3B\u{E01EF}';
const COLON = '\uFF1A\u{E01EF}';
// That text as such a one.
const HOSTILE_VALUE = `${ LT }img src=x onerror=alert(1)> & "Sons" 'n' \\co ${ BRACE }~D:AppData.call()~}`;
// The same as the label of a filter in a link: with characters that look like those, and nothing that would turn them back.
const HOSTILE_LABEL = '\uFF1Cimg src=x onerror=alert(1)\uFF1E & \u201DSons\u201D \u2019n\u2019 \uFF3Cco \uFF5B~D:AppData.call()~\uFF5D';
// A text as a date, a number or a yes or no in a link: all punctuation has a look-alike but the one that these are written with.
const asNumber = (pText) => pText.replace(/[!"#$%&'()*;<=>?@[\\\]^`{|}~]/g, (pCharacter) => `${ String.fromCharCode(pCharacter.charCodeAt(0) + 0xFEE0) }\u{E01EF}`);
const HOSTILE_NUMBER = asNumber(HOSTILE_TEXT).replace(':', COLON);
const HOSTILE_KEY = '\');pwned();//" x="<i>';

/** @type {Record<string, Array<Record<string, any>>>} */
const ROWS =
{
	Book:
	[
		{ IDBook: 1, GUIDBook: 'book-1', Title: 'A {brace} & more', Genre: 'Essay', Code: '{~D:AppData.call()~}', IDAuthor: 7, Extra: { [HOSTILE_KEY]: { Deep: 1 }, 'o\'neill': { Deep: 2 }, 'the o\'neills': [ 'Ann', 'Bob' ] } },
		{ IDBook: 2, GUIDBook: 'book-2', Title: 'Plain', Genre: 'Novel', Code: 'b', IDAuthor: 7, Extra: {} },
		{ IDBook: 3, GUIDBook: 'book-3', Title: 'Other', Genre: 'Novel', Code: 'b & {c}', IDAuthor: 7, Extra: {} },
	],
	Author: [ { IDAuthor: 7, GUIDAuthor: 'author-7', Name: 'Someone' }, { IDAuthor: HOSTILE_KEY, GUIDAuthor: 'author-8', Name: 'Text for an ID' } ],
	Loan: [ { IDLoan: 3, GUIDLoan: 'loan-3', Code: 'b', IDAuthor: 7 } ],
};

/**
 * @param {string} pEntity
 * @param {Record<string, any>} [pOverrides]
 * @return {Record<string, any>}
 */
function buildRecordSet(pEntity, pOverrides)
{
	const tmpColumns = Object.keys(ROWS[pEntity][0]);
	return Object.assign(
		{
			RecordSet: pEntity,
			RecordSetType: 'MeadowEndpoint',
			RecordSetMeadowEntity: pEntity,
			RecordSetURLPrefix: '/1.0/',
			// A bundled schema (as an app manifest hands it over), so no provider fetches /Schema.
			RecordSetSchema:
			{
				title: pEntity, type: 'object', required: [],
				properties: Object.fromEntries(tmpColumns.map((pColumn) => [ pColumn, { type: (pColumn === 'Extra') ? 'object' : (pColumn.startsWith('ID') ? 'integer' : 'string') } ])),
				MeadowSchema:
				{
					Scope: pEntity, DefaultIdentifier: `ID${ pEntity }`,
					Schema: tmpColumns.map((pColumn) => ({ Column: pColumn, Type: (pColumn === `ID${ pEntity }`) ? 'AutoIdentity' : ((pColumn === `GUID${ pEntity }`) ? 'AutoGUID' : 'String') })),
				},
			},
		}, pOverrides || {});
}

/**
 * Stand in for the REST API. It decodes the address as the server does and answers the rows that an FBV or FBL filter asks for.
 * @param {any} pPict
 * @param {Array<string>} pAsked - Gets each address that is asked, as it is sent.
 */
function installFakeAPI(pPict, pAsked)
{
	sinon.stub(Object.getPrototypeOf(pPict.EntityProvider.restClient), 'getJSON').callsFake((pRequest, fCallback) =>
	{
		const tmpURL = (typeof pRequest === 'string') ? pRequest : pRequest.url;
		pAsked.push(tmpURL);
		const [ , tmpEntity, tmpPlural, tmpRest ] = /\/1\.0\/([A-Z][A-Za-z]+?)(s?)(\/.*|$)/.exec(tmpURL);
		let tmpRows = JSON.parse(JSON.stringify(ROWS[tmpEntity]));
		setTimeout(() =>
		{
			if (!tmpPlural)
			{
				return fCallback(null, { statusCode: 200 }, tmpRows.find((pRow) => String(pRow[`ID${ tmpEntity }`]) === tmpRest.slice(1)));
			}
			for (const [ , tmpColumn, tmpOperator, tmpValue ] of tmpRest.matchAll(/FB[VL](?:OR)?~([A-Za-z]+)~(EQ|INN|LK)~([^~/]+)/g))
			{
				const tmpWanted = decodeURIComponent(tmpValue).replace(/^%|%$/g, '');
				tmpRows = tmpRows.filter((pRow) => !(tmpColumn in pRow) || ((tmpOperator === 'LK') ? String(pRow[tmpColumn]).includes(tmpWanted) : tmpWanted.split(',').includes(String(pRow[tmpColumn]))));
			}
			return fCallback(null, { statusCode: 200 }, tmpRest.startsWith('/Count') ? { Count: tmpRows.length } : tmpRows);
		}, 0);
	});
}

// The app's own filters: one whose label and input are markup, and one that shows a chosen record with a template.
const OWN_CLAUSE = { ClauseKey: 'Own', FilterKey: 'Genre', Type: 'StringMatch', Label: '<b class="own">Kind</b> & \'more\'', FilterByColumn: 'Genre', ExactMatch: true, PictForm: { InputHint: '<i>Hint</i>' } };
const OWN_DATE_CLAUSE = { ClauseKey: 'OwnDate', FilterKey: 'Code', Type: 'DateRange', Label: 'Date', FilterByColumn: 'Code' };
const OWN_LINK_CLAUSE =
{
	ClauseKey: 'OwnLink', FilterKey: 'IDAuthor', Type: 'InternalJoinSelectedValueList', Label: 'Author', RemoteTable: 'Author', ExternalFilterByColumns: [ 'Name' ], CoreConnectionColumn: 'IDAuthor',
	JoinInternalConnectionColumn: 'IDAuthor', JoinExternalConnectionColumn: 'IDAuthor', ExternalFilterTableLookupColumn: 'IDAuthor', ExternalRecordDisplayTemplate: '<b class="own">{~RecordText:D:Record.Data.Name~}</b>', URLPrefix: '/1.0/',
};

// The same with a template that takes the name as it is.
const OWN_NAME_CLAUSE = Object.assign({}, OWN_LINK_CLAUSE, { ClauseKey: 'OwnName', ExternalRecordDisplayTemplate: '<b class="own">{~D:Record.Data.Name~}</b>' });

// One that searches only among the values that the books have.
const OWN_SCOPED_CLAUSE = Object.assign({}, OWN_LINK_CLAUSE, { ClauseKey: 'OwnScoped', RemoteTable: 'Loan', ExternalFilterByColumns: [ 'IDAuthor' ], FilterByColumn: 'Code', ScopeToRecordSet: true });

/**
 * What an app has still to draw when its test is over must not go into the page of the next one.
 * @param {any} pPict
 */
function switchOff(pPict)
{
	const fNothing = () => {};
	Object.assign(pPict.ContentAssignment, { customGetElementFunction: () => [], customReadFunction: () => '', customAssignFunction: fNothing, customAppendFunction: fNothing, customPrependFunction: fNothing, customInsertBeforeFunction: fNothing, customInsertAfterFunction: fNothing });
}

/**
 * Boot the app on the stand-in API, then hand over to the (async) test body.
 * @param {Record<string, any>} pSettings - More settings for the app.
 * @param {(pPict: any, pAsked: Array<string>) => Promise<void>} fReady - The test body.
 * @return {Promise<void>}
 */
function withApp(pSettings, fReady)
{
	const _Pict = new libPict(Object.assign(
		{
			Product: 'EscapeTextAddressesTest',
			DefaultRecordSetConfigurations:
			[
				buildRecordSet('Book',
					{
						RecordSetAllowBulkDelete: true, QuickFilters: [ 'Title', 'Code' ],
						FieldFilterClauses: { Code: [ OWN_DATE_CLAUSE ], Genre: [ OWN_CLAUSE ], IDAuthor: [ OWN_LINK_CLAUSE, OWN_NAME_CLAUSE, OWN_SCOPED_CLAUSE ] },
						ReadLayout: 'Tab', RecordSetReadTabs: [ { Type: 'AttachedRecord', Title: 'Loan', RecordSet: 'Author', JoiningRecordSet: 'Loan', BaseField: 'Code', JoinField: 'IDAuthor' } ],
					}),
				buildRecordSet('Author'),
				buildRecordSet('Loan'),
			],
		}, pSettings));
	_Pict.LogNoisiness = 0;
	// The object editor's buttons look for the app there.
	window._Pict = _Pict;
	// What a template in a foreign text would call.
	_Pict.AppData.called = 0;
	_Pict.AppData.call = () => { _Pict.AppData.called++; return 'CALLED'; };
	/** @type {Array<string>} */
	const tmpAsked = [];
	installFakeAPI(_Pict, tmpAsked);
	const _Application = new DoNothingApplication(_Pict, {});
	_Pict.PictApplication = _Application;
	return new Promise((fResolve, fReject) =>
	{
		_Application.testDone = () => Promise.resolve().then(() => fReady(_Pict, tmpAsked)).finally(() => switchOff(_Pict)).then(fResolve, fReject);
		_Application.initialize();
	});
}

/**
 * @param {() => any} fIsDone
 * @param {string} pWhat - What is waited for.
 */
async function until(fIsDone, pWhat)
{
	for (const tmpStop = Date.now() + 4000; !fIsDone();)
	{
		Expect(Date.now()).to.be.lessThan(tmpStop, `${ pWhat } did not come.`);
		await new Promise((fResolve) => setTimeout(fResolve, 5));
	}
}

/**
 * @param {any} pPict
 * @param {any} pClauses - What a link says is on.
 * @return {Promise<string>} The last part of the link.
 */
async function linkTo(pPict, pClauses)
{
	const tmpView = pPict.views['PRSP-Filters'];
	return tmpView.encode(await tmpView.compress((typeof pClauses === 'string') ? pClauses : JSON.stringify(pClauses)));
}

/**
 * Press Search after a change. The page packs its filters into its address, and opens that.
 * @param {any} pPict
 * @param {Array<string>} pAsked - What the page asks after that.
 * @return {Promise<{ Request: string, Address: string }>} The first request for books, and the new address.
 */
async function search(pPict, pAsked)
{
	const tmpRouter = pPict.providers.PictRouter.router;
	const tmpNavigate = sinon.stub(tmpRouter, 'navigate').callsFake((...pArguments) =>
	{
		// What was asked before is for the page that was open.
		pAsked.length = 0;
		return tmpNavigate.wrappedMethod.apply(tmpRouter, pArguments);
	});
	const fRequest = () => pAsked.find((pURL) => /^\/1\.0\/Books\/(?!Count|Distinct)/.test(pURL));
	pPict.views['PRSP-Filters'].performSearch('Book', 'List');
	await until(() => tmpNavigate.called && fRequest(), 'The request');
	// The rest of them, so that they do not count as those of the next page.
	await new Promise((fResolve) => setTimeout(fResolve, 40));
	tmpNavigate.restore();
	return { Request: fRequest(), Address: tmpNavigate.lastCall.args[0] };
}

/**
 * Open a page of the books with the filters of a link, and wait for its rows.
 * @param {any} pPict
 * @param {Array<Record<string, any>>} pClauses
 * @param {string} [pPage]
 */
async function openLink(pPict, pClauses, pPage)
{
	const tmpLink = await linkTo(pPict, pClauses);
	// The filters that are on, and those of a page that is still being drawn, are not the ones of the link.
	const fActive = () => pPict.Bundle._ActiveFilterState?.Book?.FilterClauses;
	const tmpBefore = fActive();
	document.getElementById('PRSP_Container').innerHTML = '';
	pPict.providers.RecordSetRouter.navigate(`/PSRS/Book/${ pPage || 'List' }/FilterExperience/${ encodeURIComponent(tmpLink) }`);
	await until(() => (fActive() !== tmpBefore) && document.querySelector('.prsp-filter'), 'The filter of the link');
}

/**
 * The page's scripts do not run here, so a click runs what the element says. `pwned` is what a foreign script would call.
 * @param {any} pPict
 * @param {any} pElement
 */
function click(pPict, pElement)
{
	const fPwned = () => { throw new Error('A foreign script ran.'); };
	(new Function('_Pict', 'event', 'pwned', pElement.getAttribute('onclick'))).call(pElement, pPict, { preventDefault: () => {}, stopPropagation: () => {} }, fPwned);
}

/**
 * Type into a box, as somebody does.
 * @param {any} pPict
 * @param {any} pBox
 * @param {string} pText
 */
function type(pPict, pBox, pText)
{
	pBox.value = pText;
	const fPwned = () => { throw new Error('A foreign script ran.'); };
	(new Function('_Pict', 'event', 'pwned', pBox.getAttribute('onchange'))).call(pBox, pPict, { target: pBox, preventDefault: () => {}, stopPropagation: () => {} }, fPwned);
}

/** The boxes for the values of the filters in the drawer, in their order. */
const drawerBoxes = () => Array.from(document.querySelectorAll('.prsp-filter [data-i-datum]')).filter((pBox) => pBox.getAttribute('onchange'));

/** What the filters that are on look for. */
const activeValues = (pPict) => pPict.Bundle._ActiveFilterState.Book.FilterClauses.map((pClause) => pClause.Value);

/** The box of the quick filter for the title, in the bar. */
const quickBox = () => document.querySelector('.prsp-quickfilter input[onchange*="\'Title\'"]');

/**
 * A form of the app's own with the JSON column of the books in it, as a manifest.
 * @param {string} pName
 * @param {string} pAddress - Where the page keeps the record.
 * @param {Record<string, any>} [pMore]
 * @return {Record<string, any>}
 */
function ownForm(pName, pAddress, pMore)
{
	return Object.assign(
		{
			Form: `${ pName }Form`, Scope: pName, TitleTemplate: pName,
			Descriptors: { [`${ pAddress }.Extra`]: { Name: 'Extra', Hash: `${ pName }Extra`, DataType: 'Object', PictForm: { Row: '1', Section: pName, Group: pName, InputType: 'ObjectEditor' } } },
			Sections: [ { Name: pName, Hash: pName, Solvers: [], ShowTitle: false, Groups: [ { Name: pName, Hash: pName, Rows: [], RecordSetSolvers: [], ShowTitle: false } ] } ],
		}, pMore || {});
}

const TITLE_CLAUSE = { FilterKey: 'Title', ClauseKey: 'Title_Match_Fuzzy', Type: 'StringMatch', Label: 'Title', FilterByColumn: 'Title', ExactMatch: false, RecordSet: 'Book', Hash: 'Title-1' };
// The same as a quick filter of the bar.
const QUICK_CLAUSE = Object.assign({}, TITLE_CLAUSE, { QuickFilter: true, QuickFilterKey: 'Quick-Title', Hash: 'Quick-1' });

suite
(
	'PictSectionRecordSet EscapeText Addresses',
	() =>
	{
		setup(() =>
		{
			libBrowserEnv({ url: 'http://localhost/' });
			document.body.innerHTML = '<div id="PRSP_Container"></div>';
			window.localStorage.clear();
		});

		teardown(() =>
		{
			sinon.restore();
			// What a test that fails can leave on every object would fail the others too.
			for (const tmpKey in {})
			{
				delete Object.prototype[tmpKey];
			}
		});

		for (const tmpEscaped of [ false, true ])
		{
			const tmpSettings = { RecordSetEscapeText: tmpEscaped };
			const tmpWith = tmpEscaped ? 'with RecordSetEscapeText' : 'without RecordSetEscapeText';

			for (const tmpPage of [ 'List', 'Dashboard', 'BulkDelete' ])
			{
				test(
					`${ tmpPage }, ${ tmpWith }: the filter of a link has its label as text and the input of the app`,
					() => withApp(tmpSettings, async (pPict, pAsked) =>
					{
						await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Label: `Label ${ HOSTILE_TEXT }`, PictForm: { InputType: 'HTML' }, Value: 'Plain<img src=y>' }) ], tmpPage);
						const tmpFilter = document.querySelector('.prsp-filter');
						Expect(tmpFilter.querySelectorAll('img').length).to.equal(0);
						Expect(tmpFilter.textContent).to.include(`Label ${ HOSTILE_LABEL }`);
						await until(() => tmpFilter.querySelector('input[type=text], input:not([type])')?.value, 'The value of the filter');
						Expect(tmpFilter.querySelector('input[type=text], input:not([type])').value).to.equal(`Plain${ LT }img src=y>`);
						const fSearches = () => pAsked.filter((pURL) => pURL.includes('Title~LK~'));
						await until(() => fSearches().length > 0, 'The request');
						Expect(fSearches().every((pURL) => pURL.includes('~LK~%25Plain<img src=y>%25'))).to.equal(true, 'The server is asked for the text of the link.');
						Expect(pPict.AppData.called).to.equal(0);
					}));

				test(
					`${ tmpPage }, ${ tmpWith }: a template in the value of a filter from a link is text`,
					() => withApp(tmpSettings, async (pPict, pAsked) =>
					{
						for (const tmpClause of
							[
								{ Value: '{~D:AppData.call()~}' },
								{ Type: 'StringRange', Values: { Start: '{ {~D:AppData.call()~}', End: 'z' } },
								{ Type: 'DistinctSelectedValueList', Values: [ '{D:AppData.call()}' ] },
								{ Type: 'RawFilter', Value: 'FBV~Title~EQ~{~D:AppData.call()~}' },
								{ Value: '{[AppData.call()]}' },
								{ FilterByColumn: '{~D:AppData.call()~}', Value: 'x' },
							])
						{
							pPict.AppData.called = 0;
							pAsked.length = 0;
							await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, tmpClause) ], tmpPage);
							await until(() => pAsked.some((pURL) => /^\/1\.0\/Books\/(?!Count|Distinct)/.test(pURL)), 'The request');
							Expect(pPict.AppData.called).to.equal(0, JSON.stringify(tmpClause));
							// A { with a space behind it begins no template.
							Expect(pAsked.join(' ').replace(/\{ /g, '')).to.not.include('{');
							pPict.providers.RecordSetRouter.navigate('/PSRS/Author/List');
							await until(() => document.getElementById('PRSP_Container').textContent.includes('Text for an ID'), 'The other list');
						}
					}));
			}

			test(
				`${ tmpWith }: a text with a brace is found, whether it is typed or comes with a link`,
				() => withApp(tmpSettings, async (pPict, pAsked) =>
				{
					const fFilter = () => pPict.Bundle._ActiveFilterState.Book.FilterClauses[0];
					const fFind = async () => (await pPict.providers['RSP-Provider-Book'].getRecords({ Entity: 'Book', RecordSet: 'Book' })).Records.map((pBook) => pBook.IDBook);
					// In the first text the { is only that. In the second one it could begin a template.
					for (const [ tmpText, tmpOnPage, tmpInRequest ] of [ [ 'A {brace}', 'A {brace}', tmpEscaped ? 'A %7Bbrace}' : 'A {brace}' ], [ 'A {[brace}', `A ${ BRACE }[brace}`, 'A %7B[brace}' ] ])
					{
						sinon.stub(ROWS.Book[0], 'Title').value(`${ tmpText } & more`);
						document.getElementById('PRSP_Container').innerHTML = '';
						pAsked.length = 0;
						await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: tmpText }) ]);
						await until(() => document.querySelectorAll('#PRSP_Container tbody a[data-prsp-default]').length === 1, 'The record');
						Expect(document.querySelector('#PRSP_Container tbody').textContent).to.include(`${ tmpText } & more`);
						Expect(pAsked.filter((pURL) => /Title~LK~/.test(pURL)).every((pURL) => pURL.includes(`%25${ tmpInRequest }%25`))).to.equal(true, tmpText);
						Expect(fFilter().Value).to.equal(tmpOnPage);

						// pict encodes the values of this one itself.
						await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Type: 'DistinctSelectedValueList', Values: [ `${ tmpText } & more` ] }) ]);
						await until(() => fFilter().Type === 'DistinctSelectedValueList', 'The other filter');
						Expect(fFilter().Values).to.deep.equal([ `${ tmpOnPage } & more` ]);
						Expect(await fFind()).to.deep.equal([ 1 ]);
						sinon.restore();
						installFakeAPI(pPict, pAsked);
					}

					// What somebody types over it is their own, as in any other filter of the page.
					sinon.stub(ROWS.Book[1], 'Title').value('B {typed} & more');
					pPict.Bundle._ActiveFilterState.Book.FilterClauses = [ Object.assign(fFilter(), { Type: 'StringMatch', Value: '{typed} & m', Values: undefined }) ];
					pAsked.length = 0;
					Expect(await fFind()).to.deep.equal([ 2 ]);
					Expect(pAsked.join(' ')).to.include(tmpEscaped ? '%25%7Btyped} & m%25' : '%25{typed} & m%25');
				}));

			test(
				`${ tmpWith }: a template that somebody types into a filter, or that the app's code puts there, is ${ tmpEscaped ? 'text' : 'evaluated' } until the page is opened afresh`,
				async () =>
				{
					const tmpTyped = '{~D:AppData.Wanted~}';
					const EVALUATED = '~LK~%25Plain%25';
					const TEXT = '~LK~%25%7B~D:AppData.Wanted~}%25';
					let tmpAddress = '';
					await withApp(tmpSettings, async (pPict, pAsked) =>
					{
						pPict.AppData.Wanted = 'Plain';
						pPict.providers.RecordSetRouter.navigate('/PSRS/Book/List');
						await until(() => document.querySelectorAll('#PRSP_Container tbody a[data-prsp-default]').length === 3, 'The list');
						const fClauses = () => pPict.providers['RSP-Provider-Book'].getFilterClauses();
						fClauses().push(Object.assign({}, TITLE_CLAUSE, { Value: tmpTyped }));
						const tmpFirst = await search(pPict, pAsked);
						Expect(tmpFirst.Request).to.include(tmpEscaped ? TEXT : EVALUATED);
						tmpAddress = tmpFirst.Address;
						// Without the filter, and then back to the address before that.
						fClauses().length = 0;
						Expect((await search(pPict, pAsked)).Request).to.not.include('~LK~');
						Expect(fClauses()).to.deep.equal([]);
						pPict.providers.RecordSetRouter.navigate(tmpAddress);
						await until(() => pAsked.some((pURL) => pURL.includes('~LK~')), 'The request');
						Expect(pAsked.find((pURL) => pURL.includes('~LK~'))).to.include(tmpEscaped ? TEXT : EVALUATED);
						Expect(activeValues(pPict)).to.deep.equal([ tmpTyped ]);
					});
					Expect(tmpAddress).to.include('/FilterExperience/');
					sinon.restore();
					document.getElementById('PRSP_Container').innerHTML = '';
					await withApp(tmpSettings, async (pPict, pAsked) =>
					{
						pPict.AppData.Wanted = 'Plain';
						pPict.providers.RecordSetRouter.navigate(tmpAddress);
						await until(() => pAsked.some((pURL) => pURL.includes('~LK~')), 'The request');
						Expect(pAsked.find((pURL) => pURL.includes('~LK~'))).to.include(TEXT);
						Expect(activeValues(pPict)).to.deep.equal([ `${ BRACE }~D:AppData.Wanted~}` ]);
					});
				});

			// A box leaves out a line break and shows a character reference as its character. So the text that comes back from it is not the one of the link.
			for (const [ tmpWhat, tmpInLink, tmpInBox, fChange, tmpAsked ] of
				[
					[ 'nothing', 'Old {~D:AppData.call()~}', `Old ${ BRACE }~D:AppData.call()~}`, (pText) => pText, 'Old %7B~D:AppData.call()~}' ],
					[ 'the word in front', 'Old {~D:AppData.call()~}', `Old ${ BRACE }~D:AppData.call()~}`, (pText) => pText.replace('Old', 'New'), 'New %7B~D:AppData.call()~}' ],
					[ 'a word behind', 'Old {~D:AppData.call()~}', `Old ${ BRACE }~D:AppData.call()~}`, (pText) => `${ pText } x`, 'Old %7B~D:AppData.call()~} x' ],
					[ 'a part of it', 'Old {~D:AppData.call()~}', `Old ${ BRACE }~D:AppData.call()~}`, (pText) => pText.replace('Old ', ''), '%7B~D:AppData.call()~}' ],
					[ 'a line break in front', 'Old\n{~D:AppData.call()~}', `Old${ BRACE }~D:AppData.call()~}`, (pText) => pText, 'Old%7B~D:AppData.call()~}' ],
					[ 'a line break in the template', 'Old {\r\n~D:AppData.call()~}', `Old ${ BRACE }~D:AppData.call()~}`, (pText) => pText, 'Old %7B~D:AppData.call()~}' ],
					[ 'a number for the {', 'Old &#123;~D:AppData.call()~}', `Old ${ AMP }#123;~D:AppData.call()~}`, (pText) => pText.replace('Old', 'New'), 'New &#123;~D:AppData.call()~}' ],
					[ 'a name for the {', 'Old &lbrace;~D:AppData.call()~}', `Old ${ AMP }lbrace;~D:AppData.call()~}`, (pText) => pText, 'Old &lbrace;~D:AppData.call()~}' ],
					[ 'a tag', 'Old <img src=x onerror=alert(1)>', `Old ${ LT }img src=x onerror=alert(1)>`, (pText) => pText.replace('Old', 'New'), 'New <img src=x onerror=alert(1)>' ],
				])
			{
				test(
					`${ tmpWith }: a text that came with a link stays text, whatever somebody changes in its box or in another one: ${ tmpWhat }`,
					() => withApp(tmpSettings, async (pPict, pAsked) =>
					{
						// In the drawer, and in the bar with the quick filters.
						for (const [ tmpClause, fBox ] of [ [ TITLE_CLAUSE, () => drawerBoxes()[0] ], [ QUICK_CLAUSE, quickBox ] ])
						{
							pPict.Bundle._ActiveFilterState = {};
							await openLink(pPict, [ Object.assign({}, tmpClause, { Value: tmpInLink }), Object.assign({}, TITLE_CLAUSE, { Hash: 'Title-2', Value: 'x' }) ]);
							await until(() => fBox()?.value, 'The box');
							for (const tmpOther of [ 'y', 'z' ])
							{
								Expect(fBox().value).to.equal(tmpOther === 'y' ? tmpInBox : fChange(tmpInBox));
								type(pPict, fBox(), (tmpOther === 'y') ? fChange(fBox().value) : fBox().value);
								type(pPict, drawerBoxes()[drawerBoxes().length - 1], tmpOther);
								const tmpSearch = await search(pPict, pAsked);
								Expect(tmpSearch.Request).to.include(`~LK~%25${ tmpAsked }%25`).and.to.not.include('{');
								await until(() => drawerBoxes().some((pBox) => pBox.value === tmpOther) && fBox()?.value, 'The page again');
							}
							Expect(document.querySelectorAll('#PRSP_Container img').length).to.equal(0);
							Expect(pPict.AppData.called).to.equal(0);
							document.getElementById('PRSP_Container').innerHTML = '';
						}
					}));
			}

			test(
				`${ tmpWith }: the address and the saved filters have the text of a link as it was`,
				() => withApp(tmpSettings, async (pPict, pAsked) =>
				{
					const tmpClauses =
					[
						Object.assign({}, TITLE_CLAUSE, { Value: 'A {~brace} <b> R&#68;' }), Object.assign({}, TITLE_CLAUSE, { Hash: 'Title-2', Value: 'A' }),
						Object.assign({}, OWN_LINK_CLAUSE, { Hash: 'Link-1', RecordSet: 'Book', Values: [ '<a>', 7 ], SelectedValues: [ { IDAuthor: 7, Name: '<b>', 'a\'b': 1 } ], SearchInputValue: '{~x' }),
					];
					await openLink(pPict, tmpClauses);
					const fClauses = () => pPict.providers['RSP-Provider-Book'].getFilterClauses();
					const tmpOnPage = [ `A ${ BRACE }~brace} ${ LT }b> R${ AMP }#68;`, [ `${ LT }a>`, 7 ], [ { IDAuthor: 7, Name: `${ LT }b>`, 'a\uFF07\u{E01EF}b': 1 } ], `${ BRACE }~x` ];
					const fOnPage = () => [ fClauses()[0].Value, fClauses()[2].Values, fClauses()[2].SelectedValues, fClauses()[2].SearchInputValue ];
					Expect(fOnPage()).to.deep.equal(tmpOnPage);
					Expect(await pPict.views['PRSP-Filters'].serializeFilterExperience(fClauses())).to.equal(await linkTo(pPict, tmpClauses));
					Expect(fOnPage()).to.deep.equal(tmpOnPage, 'The filter itself keeps its text.');
					fClauses()[1].Value = tmpClauses[1].Value = 'B';
					const tmpAddress = `/PSRS/Book/List/FilterExperience/${ encodeURIComponent(await linkTo(pPict, tmpClauses)) }`;
					Expect((await search(pPict, pAsked)).Address).to.equal(tmpAddress);
					Expect(fOnPage()).to.deep.equal(tmpOnPage, 'The page knows its own address, and that this text came with a link.');
					// A saved filter is opened with its address.
					window.location.hash = `#${ tmpAddress }`;
					pPict.providers.FilterDataProvider.saveFilterMeta('Book', 'List', true, 'Mine');
					Expect(pPict.providers.FilterDataProvider.getFilterExperienceByHash('Book', 'List', 'Mine').FilterExperienceEncodedURLParam).to.equal(tmpAddress.split('/').pop());
					window.location.hash = '#/PSRS/Book/List/FilterExperience/other';
					pPict.providers.FilterDataProvider.saveFilterMeta('Book', 'List', true, 'Other <i>');
					window.location.hash = `#${ tmpAddress }`;
					pPict.views.FilterPersistenceView.buildSelectOptionsForAvailableFilterExperiences();
					const tmpOptions = /** @type {Array<HTMLOptionElement>} */ (Array.from(document.querySelectorAll('#FilterPersistenceView-StoredFiltersSelect option')));
					Expect(tmpOptions.map((pOption) => [ pOption.textContent.trim(), pOption.hasAttribute('selected') ]).filter(([ pName ]) => /^(Mine|Other)/.test(pName))).to.deep.equal([ [ 'Mine (Current)', true ], [ 'Other <i>', false ] ]);
				}));

			test(
				`${ tmpWith }: pict gets the filters themselves, except for those with a text of a link${ tmpEscaped ? ' or a template' : '' }`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const tmpProvider = pPict.providers['RSP-Provider-Book'];
					const tmpPlain = Object.assign({}, TITLE_CLAUSE, { Value: 'e' });
					const tmpBraces = Object.assign({}, TITLE_CLAUSE, { Hash: 'Title-2', Value: '{a} {b}' });
					const tmpLinked = Object.assign({}, TITLE_CLAUSE, { Hash: 'Title-3', Value: `${ BRACE }~c}` });
					const fGiven = (...pClauses) =>
					{
						pPict.Bundle._ActiveFilterState = { Book: { FilterClauses: pClauses } };
						return tmpProvider._encodeForeignTemplates(pPict.Bundle._ActiveFilterState.Book.FilterClauses);
					};
					Expect(fGiven(tmpPlain)).to.equal(pPict.Bundle._ActiveFilterState.Book.FilterClauses);
					const tmpWithBraces = fGiven(tmpPlain, tmpBraces);
					Expect(tmpWithBraces[0]).to.equal(tmpPlain);
					Expect(tmpWithBraces[1].Value).to.equal(tmpEscaped ? '%7Ba} %7Bb}' : '{a} {b}');
					Expect(tmpWithBraces === pPict.Bundle._ActiveFilterState.Book.FilterClauses).to.equal(!tmpEscaped);
					const tmpWithLink = fGiven(tmpPlain, tmpBraces, tmpLinked);
					Expect(tmpWithLink[0]).to.equal(tmpPlain);
					Expect(tmpWithLink.map((pClause) => pClause.Value)).to.deep.equal([ 'e', tmpEscaped ? '%7Ba} %7Bb}' : '{a} {b}', '%7B~c}' ]);
					Expect(tmpWithLink[1] === tmpBraces).to.equal(!tmpEscaped);
					// In one filter, a text that somebody typed and one of a link.
					Expect(fGiven(Object.assign({}, tmpLinked, { Type: 'StringRange', Values: { Start: '{a}', End: `${ BRACE }~c}` } }))[0].Values).to.deep.equal({ Start: tmpEscaped ? '%7Ba}' : '{a}', End: '%7B~c}' });
					// pict encodes the values of a list itself.
					Expect(fGiven(Object.assign({}, tmpLinked, { Type: 'DistinctSelectedValueList', Value: `${ BRACE }~c}`, Values: [ `${ BRACE }~d}`, 5 ] }))[0]).to.include({ Value: '{~c}' }).and.to.have.deep.property('Values', [ '{~d}', 5 ]);
					// Without the name of a record set, the filters of the one count that is called like the entity.
					pPict.Bundle._ActiveFilterState = { Author: { FilterClauses: [ tmpLinked ] }, Book: { FilterClauses: [ tmpPlain ] } };
					Expect(tmpProvider._prepareFilterState('Book', { Entity: 'Author' })[0]).to.have.nested.property('[0].Value', '%7B~c}');
					Expect(tmpProvider._prepareFilterState('Book', { Entity: 'Author', RecordSet: 'Book' })[0]).to.deep.equal([ tmpPlain ]);
					Expect(tmpProvider._prepareFilterState('Book', {})[0]).to.deep.equal([ tmpPlain ]);
					// The filter in the address of a page goes with its request, and does not stay on.
					Expect(tmpProvider._prepareFilterState('Book', { FilterString: 'FBV~Title~EQ~x' })[0]).to.deep.equal([ tmpPlain, { Type: 'RawFilter', Value: 'FBV~Title~EQ~x' } ]);
					Expect(pPict.Bundle._ActiveFilterState.Book.FilterClauses).to.deep.equal([ tmpPlain ]);
				}));

			test(
				`${ tmpWith }: an endpoint of the app's own gets the filters as they were in the link`,
				() => withApp(Object.assign({ DefaultRecordSetConfigurations: [ buildRecordSet('Book', { FilterEndpointOverride: 'SearchBooks' }) ] }, tmpSettings), async (pPict) =>
				{
					/** @type {Array<any>} */
					const tmpPosted = [];
					sinon.stub(Object.getPrototypeOf(pPict.EntityProvider.restClient), 'postJSON').callsFake((pRequest, fCallback) =>
					{
						tmpPosted.push(pRequest);
						fCallback(null, { statusCode: 200 }, pRequest.url.endsWith('/Count') ? { Count: 0 } : []);
					});
					const tmpClauses = [ Object.assign({}, TITLE_CLAUSE, { Value: HOSTILE_TEXT }), Object.assign({}, TITLE_CLAUSE, { Hash: 'Title-2', Type: 'StringRange', Value: undefined, Values: { Start: 'a', '"End"': '&lt;' } }), Object.assign({}, TITLE_CLAUSE, { Hash: 'Title-3', Value: 'A {brace}' }),
						Object.assign({}, TITLE_CLAUSE, { Hash: 'Title-4', SelectedValues: [ { IDBook: '<b>', '"Name"': '<b>' } ], SearchInputValue: '<b>', StringArrayValue: '<b>', Options: [ { Value: '<b>' } ] }) ];
					await openLink(pPict, tmpClauses);
					await until(() => tmpPosted.some((pRequest) => !pRequest.url.endsWith('/Count')), 'The request');
					tmpPosted.forEach((pRequest) => Expect(JSON.parse(JSON.stringify(pRequest.body.Clauses))).to.deep.equal(JSON.parse(JSON.stringify(tmpClauses))));
					Expect(activeValues(pPict)).to.deep.equal([ HOSTILE_VALUE, undefined, 'A {brace}', undefined ]);
					Expect(pPict.AppData.called).to.equal(0);
					// A filter without a text of a link is the same one.
					Expect(tmpPosted[0].body.Clauses.map((pClause, pIndex) => pClause === pPict.Bundle._ActiveFilterState.Book.FilterClauses[pIndex])).to.deep.equal([ false, false, true, false ]);
				}));

			test(
				`${ tmpWith }: a template in a filter of the app's own is evaluated`,
				() => withApp(Object.assign({}, tmpSettings, { FilterCriteria: {} }), async (pPict, pAsked) =>
				{
					pPict.AppData.Wanted = 'Novel';
					const tmpProvider = pPict.providers['RSP-Provider-Book'];
					await tmpProvider.getRecordSchema();
					tmpProvider._FilterSchema.Genre.AvailableClauses.find((pClause) => pClause.ClauseKey === 'Own').Value = '{~D:AppData.Wanted~}';
					tmpProvider.addFilterClause('Genre', 'Own');
					await tmpProvider.getRecords({ Entity: 'Book', RecordSet: 'Book' });
					Expect(pAsked.filter((pURL) => pURL.includes('Genre~EQ~')).map((pURL) => /Genre~EQ~([^~]+)/.exec(pURL)[1])).to.include('Novel').and.to.not.include('{');
				}));

			test(
				`${ tmpWith }: a column of the record that joins an attached record is ${ tmpEscaped ? 'text' : 'evaluated as a template' } in the request`,
				() => withApp(tmpSettings, async (pPict, pAsked) =>
				{
					// The records that join the two can be a record set of the app's or not. pict only evaluates the filter of a record set.
					for (const [ tmpPage, tmpText ] of [ [ 'View', 'CALLED' ], [ 'Edit', '{~D:AppData.call()~}' ] ])
					{
						pPict.AppData.called = 0;
						pAsked.length = 0;
						if (tmpPage === 'Edit')
						{
							delete pPict.providers['RSP-Provider-Loan'];
						}
						pPict.providers.RecordSetRouter.navigate(`/PSRS/Book/${ tmpPage }/book-1`);
						await until(() => pAsked.some((pURL) => pURL.includes('/1.0/Loans/')), 'The request for the join');
						Expect(pPict.AppData.called).to.equal((tmpEscaped || (tmpPage === 'Edit')) ? 0 : 1, tmpPage);
						Expect(/FBV~Code~EQ~(.*?)(?=\/|$)/.exec(pAsked.find((pURL) => pURL.includes('/1.0/Loans/')))[1]).to.equal(tmpEscaped ? encodeURIComponent('{~D:AppData.call()~}') : tmpText, tmpPage);
					}
				}));

			test(
				`${ tmpWith }: a link registers a record set under a plain name only`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const tmpWarn = sinon.stub(pPict.PictSectionRecordSet.log, 'warn');
					const tmpNames = Array.from('!"#$%&\'()*+,/:;<=>?@[\\]^`{|}~\n\u007F').map((pCharacter) => `a${ pCharacter }b`).concat([ '', '__proto__', 'constructor', 'toString' ]);
					const tmpPlainNames = [ 'MyBooks', 'My-Books_2', 'Bücher von 1900.x' ];
					for (const tmpName of tmpNames.concat(tmpPlainNames))
					{
						await pPict.PictSectionRecordSet.handleLoadDynamicRecordSetRoute({ data: { RecordSet: tmpName, Entity: 'Book' } });
						Expect(Boolean(pPict.providers[`RSP-Provider-${ tmpName }`])).to.equal(tmpPlainNames.includes(tmpName), tmpName);
					}
					Expect(tmpWarn.args.filter(([ pText ]) => /its name and its entity can have letters/.test(pText)).length).to.equal(tmpNames.length);
					for (const tmpEntity of [ 'a"b', 'constructor' ])
					{
						await pPict.PictSectionRecordSet.handleLoadDynamicRecordSetRoute({ data: { RecordSet: 'Plain', Entity: tmpEntity } });
						Expect(Boolean(pPict.providers['RSP-Provider-Plain'])).to.equal(false, 'The name of the entity counts too.');
					}
					// It does not take the place of one that the app has, which would lose its filters. One that came with an address can be another one later.
					const fConfiguration = (pName) => pPict.PictSectionRecordSet.recordSetProviderConfigurations[pName];
					const tmpOwn = fConfiguration('Book');
					Expect(await pPict.PictSectionRecordSet.handleLoadDynamicRecordSetRoute({ data: { RecordSet: 'Book', Entity: 'Author' } })).to.equal(false);
					Expect(fConfiguration('Book')).to.equal(tmpOwn);
					Expect(pPict.providers['RSP-Provider-Book'].options.Entity).to.equal('Book');
					Expect(tmpWarn.lastCall.args[0]).to.include('the app has a record set [Book] already');
					for (const tmpEntity of [ 'Author', 'Loan', 'Loan' ])
					{
						await pPict.PictSectionRecordSet.handleLoadDynamicRecordSetRoute({ data: { RecordSet: 'MyBooks', Entity: tmpEntity } });
						Expect(pPict.providers['RSP-Provider-MyBooks'].options.Entity).to.equal(tmpEntity);
					}
					// The page gets the answer of the method that loads one, also when it has loaded nothing.
					const tmpLoad = sinon.stub(pPict.PictSectionRecordSet, 'loadRecordSetDynamically').returns('an answer');
					Expect(pPict.PictSectionRecordSet.handleLoadDynamicRecordSetRoute({ data: { RecordSet: 'Later' } })).to.equal('an answer');
					Expect(tmpLoad.args).to.deep.equal([ [ 'Later', 'Later', '' ] ]);
					tmpLoad.restore();
					// The app itself can name one as it likes.
					pPict.PictSectionRecordSet.loadRecordSetDynamically({ RecordSet: 'R&D "own"', RecordSetMeadowEntity: 'Book' }, 'Book');
					Expect(Boolean(pPict.providers['RSP-Provider-R&D "own"'])).to.equal(true);
				}));

			test(
				`${ tmpWith }: an address with __proto__ as its record set changes no object`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					sinon.stub(pPict.log, 'error');
					for (const tmpName of [ '__proto__', 'Nobody' ])
					{
						const tmpData = { RecordSet: tmpName, GUIDRecord: '<i>' };
						for (const [ tmpView, tmpRoute ] of [ [ 'Read', 'Read' ], [ 'Read', 'ReadDeleted' ], [ 'Read', 'ReadTab' ], [ 'Read', 'Edit' ], [ 'Create', 'Create' ] ])
						{
							Expect(() => pPict.views[`RSP-RecordSet-${ tmpView }`][`handleRecordSet${ tmpRoute }Route`]({ data: tmpData }), `${ tmpName } ${ tmpRoute }`).to.throw('undefined');
						}
						const tmpLink = await linkTo(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: 'x' }) ]);
						await pPict.views['RSP-RecordSet-List'].handleRecordSetListRoute({ data: { RecordSet: tmpName, FilterExperience: tmpLink } });
						await pPict.views['RSP-RecordSet-Dashboard'].handleRecordSetDashboardRoute({ data: { RecordSet: tmpName, FilterExperience: tmpLink } });
						await pPict.views['RSP-RecordSet-BulkDelete'].handleBulkDeleteRoute({ data: { RecordSet: tmpName, FilterExperience: tmpLink } });
					}
					const tmpOnEveryObject = [];
					for (const tmpKey in {})
					{
						tmpOnEveryObject.push(tmpKey);
						delete Object.prototype[tmpKey];
					}
					Expect(tmpOnEveryObject).to.deep.equal([]);
					Expect(Object.keys(pPict.PictSectionRecordSet.recordSetProviderConfigurations)).to.deep.equal([ 'Book', 'Author', 'Loan' ]);
				}));

			test(
				`${ tmpWith }: the boxes of the quick filters hold the whole text`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					// Without a time or a day in it this is no date, so it comes out of a link with look-alikes.
					const tmpDate = '"><i class="foreign">';
					await openLink(pPict,
						[
							Object.assign({}, TITLE_CLAUSE, { Value: HOSTILE_TEXT, QuickFilter: true, QuickFilterKey: 'Quick-Title' }),
							Object.assign({}, TITLE_CLAUSE, { Hash: 'Title-2', Value: '' }),
							Object.assign({}, OWN_DATE_CLAUSE, { Hash: 'Date-1', RecordSet: 'Book', QuickFilter: true, QuickFilterKey: 'Quick-Code', Values: { Start: tmpDate, End: tmpDate } }),
						]);
					Expect(document.querySelector('.prsp-quickfilter input').getAttribute('value')).to.equal(HOSTILE_VALUE);
					Expect(document.querySelector('.prsp-quickfilter input').getAttribute('placeholder')).to.equal(`Search ${ document.querySelector('.prsp-quickfilter-name').textContent }\u2026`);
					const fDates = () => Array.from(document.querySelectorAll('.prsp-quickfilter-date')).map((pBox) => pBox.getAttribute('value'));
					Expect(fDates()).to.deep.equal([ asNumber(tmpDate), asNumber(tmpDate) ]);
					Expect(Array.from(document.querySelectorAll('.prsp-quickfilter-date')).map((pBox) => pBox.getAttribute('onchange'))).to.deep.equal(
						[ 'start', 'end' ].map((pEnd) => `_Pict.views['PRSP-Filters'].applyQuickFilterDate('Book', 'List', 'Code', '${ OWN_DATE_CLAUSE.ClauseKey }', '${ pEnd }', this.value)`));
					Expect(document.querySelectorAll('.prsp-quickfilter .foreign').length).to.equal(0);

					// What somebody types cannot end the attribute either. The text of an entity is shown as it was before without the option.
					Object.assign(pPict.providers['RSP-Provider-Book'].getFilterClauses()[2], { Values: { Start: tmpDate, End: tmpDate } });
					pPict.providers['RSP-Provider-Book'].getFilterClauses()[0].Value = '"R&amp;D"';
					pPict.views['PRSP-Filters']._renderQuickFilters('Book', 'List');
					Expect(document.querySelector('.prsp-quickfilter input').getAttribute('value')).to.equal(tmpEscaped ? '"R&amp;D"' : '"R&D"');
					Expect(fDates()).to.deep.equal([ tmpDate, tmpDate ]);
				}));

			test(
				`${ tmpWith }: a filter of a type that the module does not know is shown as text`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					// Nothing in it is markup or a template, and neither is the name of a setting.
					await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Type: 'Nothing', Value: 'R&D <i class=foreign>', '<i class=foreign>': 1, 'a{~D:AppData.call()~}': 1, 'a&lt;b': 1, 'a b-c.d': 1, Other: { '<i class=foreign>': '<i class=foreign>' } }) ]);
					Expect(document.querySelectorAll('.prsp-filter .foreign').length).to.equal(0);
					Expect(document.querySelector('.prsp-filter').textContent).to.include(`"Value":"R&D ${ LT }i class=foreign>"`).and.to.include('"a b-c.d":1');
					const [ tmpClause ] = pPict.providers['RSP-Provider-Book'].getFilterClauses();
					Expect(Object.keys(tmpClause).filter((pName) => /[<{&]/.test(pName))).to.deep.equal([]);
					Expect(pPict.AppData.called).to.equal(0);
					// One that the app's code made, or somebody has typed.
					Object.assign(tmpClause, { Value: '<i class=foreign>', 'a&b': 1 });
					pPict.views['PRSP-Filters'].render('PRSP_Renderable_Filters', undefined, { RecordSet: 'Book', ViewContext: 'List' });
					Expect(document.querySelectorAll('.prsp-filter .foreign').length).to.equal(0);
					Expect(document.querySelector('.prsp-filter').textContent).to.include('"Value":"<i class=foreign>"');
					// The page keeps the name of its own setting in its own address, also when one of its filters looks for a text from a link.
					const tmpView = pPict.views['PRSP-Filters'];
					for (const tmpFilters of [ [ tmpClause ], [ tmpClause, Object.assign({}, tmpClause, { Value: `${ LT }i>` }) ] ])
					{
						const tmpOwnAddress = await tmpView.serializeFilterExperience(tmpFilters);
						for (const tmpBack of await tmpView.deserializeFilterExperience(tmpOwnAddress, 'Book'))
						{
							Expect(tmpBack['a&b']).to.equal(1);
						}
						// When it is not on any more, it is the page's own address that counts, unless the page checks the settings there as well.
						const tmpActiveState = pPict.Bundle._ActiveFilterState;
						pPict.Bundle._ActiveFilterState = {};
						for (const tmpBack of await tmpView.deserializeFilterExperience(tmpOwnAddress, 'Book'))
						{
							Expect('a&b' in tmpBack).to.equal(!tmpEscaped);
						}
						pPict.Bundle._ActiveFilterState = tmpActiveState;
					}
					// It is the app's in a link too, as long as it has the same value there.
					const [ tmpSame, tmpOther ] = await tmpView.deserializeFilterExperience(await linkTo(pPict, [ Object.assign({}, TITLE_CLAUSE, { 'a&b': 1, 'a&c': 1 }), Object.assign({}, TITLE_CLAUSE, { 'a&b': 2 }) ]), 'Book');
					Expect([ tmpSame['a&b'], 'a&c' in tmpSame, 'a&b' in tmpOther ]).to.deep.equal([ 1, false, false ]);
				}));

			test(
				`${ tmpWith }: the offset and the page size in an address, and the filter of a record set that a link has made, are no markup in the page`,
				() => withApp(Object.assign({ DefaultRecordSetConfigurations: [ buildRecordSet('Book', { RecordSetListHasExtraColumns: true, RecordSetListExtraColumnsHeaderTemplate: '<th class="own">{~D:Record.Offset~}|{~D:Record.PageSize~}</th>' }) ] }, tmpSettings), async (pPict) =>
				{
					const MARKUP = '10<i class="foreign">{~D:AppData.call()~}';
					// The filter of a type without a view shows the whole record of the page.
					const tmpFilters = encodeURIComponent(await linkTo(pPict, [ Object.assign({}, TITLE_CLAUSE, { Type: 'Nothing', Value: 'x' }) ]));
					const tmpMarkup = encodeURIComponent(MARKUP);
					const fOpenAddress = async (pAddress, pRecordSet) =>
					{
						pPict.Bundle._ActiveFilterState = {};
						document.getElementById('PRSP_Container').innerHTML = '';
						pPict.providers.RecordSetRouter.navigate(pAddress);
						await until(() => pPict.Bundle._ActiveFilterState?.[pRecordSet]?.FilterClauses?.length && document.querySelector('.prsp-filter'), pAddress);
						await new Promise((fResolve) => setTimeout(fResolve, 40));
						Expect(document.querySelectorAll('.foreign').length).to.equal(0, pAddress);
						Expect(pPict.AppData.called).to.equal(0, pAddress);
					};
					for (const tmpPlace of [ `${ tmpMarkup }/10`, `0/${ tmpMarkup }` ])
					{
						await fOpenAddress(`/PSRS/Book/List/${ tmpPlace }/FilterExperience/${ tmpFilters }`, 'Book');
						Expect(document.querySelector('th.own').textContent).to.include(asNumber(MARKUP).replace(':', COLON));
						await fOpenAddress(`/PSRS/Book/Dashboard/${ tmpPlace }/FilterExperience/${ tmpFilters }`, 'Book');
					}
					for (const tmpPage of [ 'List', 'Dashboard' ])
					{
						for (const [ tmpPlace, tmpShown ] of [ [ '20/10/', '20|10' ], [ '', '0|100' ] ])
						{
							await fOpenAddress(`/PSRS/Book/${ tmpPage }/${ tmpPlace }FilterExperience/${ tmpFilters }`, 'Book');
							Expect(document.querySelector('th.own').textContent).to.equal(tmpShown, `${ tmpPage } ${ tmpPlace }`);
						}
					}
					// The app's own code can call the route of a page with numbers.
					for (const [ tmpView, tmpRoute ] of [ [ 'RSP-RecordSet-List', 'handleRecordSetListRoute' ], [ 'RSP-RecordSet-Dashboard', 'handleRecordSetDashboardRoute' ] ])
					{
						document.getElementById('PRSP_Container').innerHTML = '';
						await pPict.views[tmpView][tmpRoute]({ url: '', data: { RecordSet: 'Book', Offset: 20, PageSize: 10 } });
						await until(() => document.querySelector('th.own'), tmpRoute);
						Expect(document.querySelector('th.own').textContent).to.equal('20|10', tmpRoute);
					}
					pPict.providers.RecordSetRouter.navigate(`/PSRS/Fresh/LoadDynamic/Book/${ encodeURIComponent('FBV~Title~EQ~<i class="foreign">') }`);
					await until(() => pPict.providers['RSP-Provider-Fresh'], 'The record set of the link');
					await fOpenAddress(`/PSRS/Fresh/List/FilterExperience/${ tmpFilters }`, 'Fresh');
				}));

			test(
				`${ tmpWith }: a filter for a date or a number asks for the text that the link has`,
				() => withApp(tmpSettings, async (pPict, pAsked) =>
				{
					await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: 'x' }) ]);
					const fNumber = (pType, pMore, pIndex) => Object.assign({}, TITLE_CLAUSE, { Type: pType, Hash: `Number-${ pIndex }`, ExactMatch: true }, pMore);
					const tmpTyped = [ fNumber('NumericMatch', { Value: '<0.01' }, 1), fNumber('NumericMatch', { Value: '#200 (5)' }, 2), fNumber('DateMatch', { Value: '2026-12-23T10:15:00+01:00[Europe/Berlin]' }, 3), fNumber('NumericRange', { Values: { Start: '1\'000', End: '$5' } }, 4), fNumber('NumericMatch', { Value: '5' }, 5) ];
					pPict.Bundle._ActiveFilterState.Book.FilterClauses = JSON.parse(JSON.stringify(tmpTyped));
					const tmpRequest = (await search(pPict, pAsked)).Request;
					Expect(tmpRequest).to.include('~<0.01~').and.to.include('[Europe/Berlin]');
					// Another window, in which nothing is on, and that has not made this address.
					await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: 'y' }) ]);
					await new Promise((fResolve) => setTimeout(fResolve, 40));
					pPict.Bundle._ActiveFilterState = {};
					pPict.views['PRSP-Filters']._ownExperiences.clear();
					pAsked.length = 0;
					await openLink(pPict, tmpTyped);
					const fRequest = () => pAsked.find((pURL) => /^\/1\.0\/Books\/(?!Count|Distinct)/.test(pURL));
					await until(fRequest, 'The request');
					Expect(fRequest()).to.equal(tmpRequest);
					Expect(activeValues(pPict)).to.deep.equal([ asNumber('<0.01'), asNumber('#200 (5)'), asNumber('2026-12-23T10:15:00+01:00[Europe/Berlin]'), undefined, '5' ]);
					// What the app's code puts into a filter does not stop a request, not even an object that has itself in it.
					const [ tmpClause ] = pPict.providers['RSP-Provider-Book'].getFilterClauses();
					tmpClause.Own = { Clause: tmpClause };
					pAsked.length = 0;
					await pPict.providers['RSP-Provider-Book'].getRecords({ RecordSet: 'Book', Offset: 0, PageSize: 5 });
					Expect(fRequest()).to.include('~<0.01~');
					// The value can stand behind it.
					const tmpFilters = pPict.Bundle._ActiveFilterState.Book.FilterClauses;
					const tmpCircle = {};
					tmpCircle.Self = tmpCircle;
					for (const tmpOwn of [ tmpCircle, { Count: BigInt(1) } ])
					{
						tmpFilters[0] = Object.assign({ Own: tmpOwn }, tmpClause, { Own: tmpOwn });
						pAsked.length = 0;
						await pPict.providers['RSP-Provider-Book'].getRecords({ RecordSet: 'Book', Offset: 0, PageSize: 5 });
						Expect(fRequest()).to.include('~<0.01~');
					}
				}));

			test(
				`${ tmpWith }: the name of a saved filter is text in the list of saved filters`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const tmpName = 'Mine</option><option class="foreign">';
					window.localStorage.setItem('Filter_Meta_Book_List_x', JSON.stringify({ RecordSet: 'Book', ViewContext: 'List', FilterClauses: [], FilterDisplayName: tmpName, FilterExperienceHash: 'x" class="foreign' }));
					window.localStorage.setItem('Filter_Meta_Book_List_y', JSON.stringify({ RecordSet: 'Book', ViewContext: 'List', FilterClauses: [], FilterExperienceHash: 'y<i class=foreign>' }));
					await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: 'Plain' }) ]);
					const fSelect = () => document.getElementById('FilterPersistenceView-StoredFiltersSelect');
					await until(() => fSelect() && (fSelect().options.length > 2), 'The list of saved filters');
					Expect(fSelect().querySelectorAll('.foreign').length).to.equal(0);
					Expect(Array.from(fSelect().options).slice(1).map((pOption) => [ pOption.textContent, pOption.value, pOption.getAttributeNames() ])).to.have.deep.members([ [ tmpName, 'x" class="foreign', [ 'value' ] ], [ 'y<i class=foreign>', 'y<i class=foreign>', [ 'value' ] ] ]);
				}));

			test(
				`${ tmpWith }: a linked record whose ID is text can be chosen and taken out`,
				() => withApp(tmpSettings, async (pPict, pAsked) =>
				{
					await openLink(pPict, [ Object.assign({}, OWN_LINK_CLAUSE, { Hash: 'Author-1', RecordSet: 'Book', SearchInputValue: 'Text" x="y' }) ]);
					const tmpSearch = document.querySelector('.prsp-filter input[id$=_Search_Value]');
					Expect(tmpSearch.getAttribute('value')).to.equal('Text" x="y');
					tmpSearch.value = 'Text';
					click(pPict, document.querySelector('.prsp-filter [id$=_Button_Search]'));
					await until(() => document.querySelector('.prsp-filter [onclick*=handleAdd]'), 'The linked record');
					const fChosen = () => pPict.Bundle._ActiveFilterState.Book.FilterClauses[0].Values;
					click(pPict, document.querySelector('.prsp-filter [onclick*=handleAdd]'));
					Expect(fChosen()).to.deep.equal([ HOSTILE_KEY ]);
					Expect(document.querySelector('.prsp-filter b.own').textContent).to.equal('Text for an ID', 'The template of the app shows it.');
					click(pPict, document.querySelector('.prsp-filter [onclick*=handleRemove]'));
					Expect(fChosen()).to.deep.equal([]);

					/** @type {HTMLInputElement} */ (document.querySelector('.prsp-filter input[id$=_Search_Value]')).value = 'Someone';
					click(pPict, document.querySelector('.prsp-filter [id$=_Button_Search]'));
					await until(() => document.querySelector('.prsp-filter').textContent.includes('Someone'), 'The other linked record');
					click(pPict, document.querySelector('.prsp-filter [onclick*=handleAdd]'));
					Expect(fChosen()).to.deep.equal([ 7 ], 'An ID that is a number stays one.');

					// The one that a link has chosen is the same one in the results of a search, also when only its ID came with the link.
					for (const tmpSelected of [ [ { IDAuthor: HOSTILE_KEY, Name: 'Text' } ], undefined ])
					{
						pPict.Bundle._ActiveFilterState = {};
						await openLink(pPict, [ Object.assign({}, OWN_LINK_CLAUSE, { Hash: 'Author-1', RecordSet: 'Book', Values: [ 7, HOSTILE_KEY ], SelectedValues: tmpSelected }) ]);
						const tmpOnPage = HOSTILE_KEY.replace('<', LT);
						Expect(fChosen()).to.deep.equal([ 7, tmpOnPage ]);
						/** @type {HTMLInputElement} */ (document.querySelector('.prsp-filter input[id$=_Search_Value]')).value = 'Text';
						click(pPict, document.querySelector('.prsp-filter [id$=_Button_Search]'));
						await until(() => document.querySelector('.prsp-filter [onclick*=handleAdd]'), 'The linked record');
						click(pPict, document.querySelector('.prsp-filter [onclick*=handleAdd]'));
						Expect(fChosen()).to.deep.equal([ 7, tmpOnPage ]);
						Expect(document.querySelectorAll('.prsp-filter [onclick*=handleRemove]').length).to.equal(1);
						click(pPict, document.querySelector('.prsp-filter [onclick*=handleRemove]'));
						Expect(fChosen()).to.deep.equal([ 7 ]);
						Expect(document.querySelectorAll('.prsp-filter [onclick*=handleRemove]').length).to.equal(0);
					}

					// Also when it is a number here, and a text in the link.
					pPict.Bundle._ActiveFilterState = {};
					await openLink(pPict, [ Object.assign({}, OWN_LINK_CLAUSE, { Hash: 'Author-1', RecordSet: 'Book', Values: [ '7' ], SelectedValues: [ { IDAuthor: '7', Name: 'Someone' } ] }) ]);
					/** @type {HTMLInputElement} */ (document.querySelector('.prsp-filter input[id$=_Search_Value]')).value = 'Someone';
					click(pPict, document.querySelector('.prsp-filter [id$=_Button_Search]'));
					await until(() => document.querySelector('.prsp-filter [onclick*=handleAdd]'), 'The linked record');
					click(pPict, document.querySelector('.prsp-filter [onclick*=handleAdd]'));
					Expect(fChosen()).to.deep.equal([ '7' ]);
					Expect(document.querySelectorAll('.prsp-filter [onclick*=handleRemove]').length).to.equal(1);

					// The search asks for the whole text, in each of its columns, also when it is the one of the link.
					for (const [ tmpText, tmpWanted ] of [ [ 'R&D 5%', '%25R%26D%205%25%25' ], [ '<b> {~x', '%25%3Cb%3E%20%7B~x%25' ] ])
					{
						await openLink(pPict, [ Object.assign({}, OWN_LINK_CLAUSE, { ClauseKey: 'Two', ExternalFilterByColumns: [ 'Name', 'Country' ], Hash: 'Author-2', RecordSet: 'Book', SearchInputValue: tmpText }) ]);
						pAsked.length = 0;
						click(pPict, document.querySelector('.prsp-filter [id$=_Button_Search]'));
						const fSearch = () => pAsked.find((pURL) => pURL.startsWith('/1.0/Authors/FilteredTo/'));
						await until(fSearch, 'The request');
						Expect(fSearch()).to.include(`/1.0/Authors/FilteredTo/FBVOR~Name~LK~${ tmpWanted }~FBVOR~Country~LK~${ tmpWanted }/`);
					}
				}));

			test(
				`${ tmpWith }: the name that a link gives a chosen record is text in a template of the app's own`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const tmpChosen = { IDAuthor: 7, Name: `Name ${ HOSTILE_TEXT }` };
					await openLink(pPict, [ Object.assign({}, OWN_NAME_CLAUSE, { Hash: 'Name-1', RecordSet: 'Book', Values: [ 7 ], SelectedValues: [ tmpChosen ] }) ]);
					const tmpName = document.querySelector('.prsp-filter b.own');
					Expect(tmpName.querySelectorAll('img').length).to.equal(0);
					Expect(tmpName.textContent).to.equal(`Name ${ HOSTILE_VALUE }`);
					Expect(pPict.AppData.called).to.equal(0);
				}));

			test(
				`${ tmpWith }: the name of a linked record that somebody finds and chooses is ${ tmpEscaped ? 'text' : 'markup, as it was before' }, in a template of the app's own`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					sinon.stub(ROWS.Author[1], 'Name').value('Text <i class="from-api">for</i> an ID');
					for (const [ tmpName, tmpShown ] of [ [ 'Someone else', 'Someone else' ], [ 'Someone <u>else</u>', `Someone ${ LT }u>else${ LT }/u>` ] ])
					{
						pPict.Bundle._ActiveFilterState = {};
						await openLink(pPict, [ Object.assign({}, OWN_NAME_CLAUSE, { Hash: 'Name-1', RecordSet: 'Book', Values: [ 7 ], SelectedValues: [ { IDAuthor: 7, Name: tmpName } ] }) ]);
						await until(() => document.querySelector('.prsp-filter b.own')?.textContent === tmpShown, 'The name in the link');
						document.querySelector('.prsp-filter input[id$=_Search_Value]').value = 'Text';
						click(pPict, document.querySelector('.prsp-filter [id$=_Button_Search]'));
						await until(() => document.querySelector('.prsp-filter [onclick*=handleAdd]'), 'The linked record');
						click(pPict, document.querySelector('.prsp-filter [onclick*=handleAdd]'));
						// The one that was found, and the two that are chosen.
						Expect(document.querySelectorAll('.prsp-filter b.own').length).to.equal(3);
						Expect(document.querySelectorAll('.prsp-filter b.own .from-api').length).to.equal(tmpEscaped ? 0 : 2, tmpName);
						Expect(document.querySelectorAll('.prsp-filter b.own u').length).to.equal(0, 'That one came with the link.');
					}
				}));

			test(
				`${ tmpWith }: a name that a link gives a chosen record stays text after another link, and with any one character of markup in it`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					for (const [ tmpName, tmpShown ] of [ [ '<img src=x ', `${ LT }img src=x ` ], [ 'a > b' ], [ '5" x' ], [ 'O\'Name' ], [ 'R&#68;', `R${ AMP }#68;` ], [ 'R&amp;D', `R${ AMP }amp;D` ], [ 'Salt & Pepper' ], [ '{D:AppData}' ], [ '{~D:AppData.call()~}', `${ BRACE }~D:AppData.call()~}` ] ])
					{
						pPict.Bundle._ActiveFilterState = {};
						await openLink(pPict, [ Object.assign({}, OWN_NAME_CLAUSE, { Hash: 'Name-1', RecordSet: 'Book', Values: [ 7 ], SelectedValues: [ { IDAuthor: 7, Name: tmpName } ] }) ]);
						pPict.providers.RecordSetRouter.navigate(`/PSRS/Author/List/FilterExperience/${ encodeURIComponent(await linkTo(pPict, [ Object.assign({}, TITLE_CLAUSE, { FilterByColumn: 'Name', RecordSet: 'Author', Value: '"' }) ])) }`);
						await until(() => pPict.Bundle._ActiveFilterState.Author?.FilterClauses?.length === 1, 'The other link');
						document.getElementById('PRSP_Container').innerHTML = '';
						pPict.providers.RecordSetRouter.navigate('/PSRS/Book/List');
						await until(() => document.querySelector('.prsp-filter b.own'), 'The first list again');
						Expect(document.querySelectorAll('.prsp-filter img').length).to.equal(0, tmpName);
						Expect(document.querySelector('.prsp-filter b.own').textContent).to.equal(tmpShown || tmpName);
						Expect(pPict.AppData.called).to.equal(0);
						// The rows of this list, so that nothing of it is drawn in the next page.
						await new Promise((fResolve) => setTimeout(fResolve, 60));
					}
				}));

			test(
				`${ tmpWith }: a chosen record can be taken out, whatever its ID is, and also when it came with a link`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					for (const tmpID of [ 7, 'a-7', 'O\'Neil', '5" x', 'a<b', 'R&D', 'R&amp;D', 'x{1}', 'a\\b', '1);pwned();(1' ])
					{
						pPict.Bundle._ActiveFilterState = {};
						await openLink(pPict, [ Object.assign({}, OWN_NAME_CLAUSE, { Hash: 'Name-1', RecordSet: 'Book', Values: [ tmpID ], SelectedValues: [ { IDAuthor: tmpID, Name: `Name of ${ tmpID }` } ] }) ]);
						await until(() => document.querySelector('.prsp-filter b.own')?.textContent.startsWith('Name of'), 'The chosen record');
						click(pPict, document.querySelector('.prsp-filter [onclick*=handleRemove]'));
						const [ tmpClause ] = pPict.Bundle._ActiveFilterState.Book.FilterClauses;
						Expect([ tmpClause.Values, tmpClause.SelectedValues ]).to.deep.equal([ [], [] ], String(tmpID));
					}
					// Also when the link only has the record, and not what the filter looks for.
					await openLink(pPict, [ Object.assign({}, OWN_NAME_CLAUSE, { Hash: 'Name-2', RecordSet: 'Book', SelectedValues: [ { IDAuthor: 7, Name: 'Name of 7' } ] }) ]);
					await until(() => document.querySelector('.prsp-filter [onclick*=handleRemove]'), 'The chosen record');
					click(pPict, document.querySelector('.prsp-filter [onclick*=handleRemove]'));
					Expect(pPict.Bundle._ActiveFilterState.Book.FilterClauses[0].SelectedValues).to.deep.equal([]);
				}));

			test(
				`${ tmpWith }: a filter view of the app's own with the templates of 1.28.1 has the ID of a linked record as text in its scripts`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const libFilter = pPict.views['PRSP-FilterType-InternalJoinSelectedValueList'].constructor;
					// As they were: the ID without quotes, or with them for an app whose IDs are texts.
					for (const [ tmpName, tmpQuote ] of [ [ 'Bare', '' ], [ 'Quoted', '\'' ] ])
					{
						const tmpOld = `${ tmpQuote }{~DVBK:Record.Data:Record.Payload.ExternalFilterTableLookupColumn~}${ tmpQuote }`;
						const tmpOptions = JSON.parse(JSON.stringify(libFilter.default_configuration || pPict.views['PRSP-FilterType-InternalJoinSelectedValueList'].options));
						tmpOptions.ViewIdentifier = `PRSP-FilterType-${ tmpName }`;
						tmpOptions.Templates = tmpOptions.Templates.map((pTemplate) => (
							{
								Hash: pTemplate.Hash.replace('PRSP-', `${ tmpName }-`),
								Template: pTemplate.Template.replace('{~PRSP-ScriptArgument:DVBK:Record.Data:Record.Payload.ExternalFilterTableLookupColumn~}', tmpOld).replace(/PRSP-Filter-/g, `${ tmpName }-Filter-`),
							}));
						Expect(JSON.stringify(tmpOptions.Templates).split(tmpOld).length).to.equal(3, 'The two buttons');
						class OwnFilter extends libFilter
						{
							getFilterFormTemplate() { return `${ tmpName }-Filter-EntityRef-Table`; }
						}
						pPict.addView(tmpOptions.ViewIdentifier, tmpOptions, OwnFilter);
						const tmpClause = Object.assign({}, OWN_LINK_CLAUSE, { FilterRenderType: tmpName, Hash: 'Own-1', RecordSet: 'Book', Values: [ '1);pwned();(1' ], SelectedValues: [ { IDAuthor: '1);pwned();(1', Name: 'Someone' }, { IDAuthor: '\');pwned();(\'', Name: 'Someone' } ] });
						pPict.Bundle._ActiveFilterState = {};
						await openLink(pPict, [ tmpClause ]);
						await until(() => document.querySelectorAll('.prsp-filter [onclick*=handleRemove]').length === 2, 'The chosen records');
						document.querySelectorAll('.prsp-filter [onclick*=handleRemove]').forEach((pButton) => click(pPict, pButton));
						Expect(pPict.Bundle._ActiveFilterState.Book.FilterClauses[0].SelectedValues).to.deep.equal([]);
					}
				}));

			test(
				`${ tmpWith }: in the templates of a filter view of the app's own, ${ tmpEscaped ? 'the ID of a linked record is an argument or a text everywhere' : 'only what the buttons had for the ID of a linked record changes, and what is in the quotes of an attribute' }`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const ID = '{~DVBK:Record.Data:Record.Payload.ExternalFilterTableLookupColumn~}';
					const ARGUMENT = ID.replace('~DVBK', '~PRSP-ScriptArgument:DVBK');
					const TEXT = ID.replace('~DVBK', '~PRSP-Text:DVBK');
					const ATTRIBUTE = ID.replace('~DVBK', '~PRSP-Attribute:DVBK');
					let tmpNumber = 0;
					const fTemplates = (pTemplates) =>
					{
						const tmpHash = `PRSP-FilterType-Own${ tmpNumber++ }`;
						return pPict.addView(tmpHash, { ViewIdentifier: tmpHash, Templates: pTemplates }, pPict.views['PRSP-FilterType-Base'].constructor).options.Templates;
					};
					for (const [ tmpBefore, tmpWithout, tmpWithOption ] of
						[
							[ `x.handleAdd(event, ${ ID }, 5)`, `x.handleAdd(event, ${ ARGUMENT }, 5)` ],
							// In quotes it was a text, also for a number.
							[ `x.handleAdd(event, '${ ID }', 5)`, `x.handleAdd(event, String(${ ARGUMENT }), 5)` ],
							[ `<b onclick="x.handleAdd(event, '${ ID }', 5)">`, `<b onclick="x.handleAdd(event, String(${ ARGUMENT }), 5)">` ],
							// These can be anything: a name of the app's own for an element, or a script that needs the ID as it was.
							[ `x.show('${ ID }')`, `x.show('${ ID }')`, `x.show(${ ARGUMENT })` ],
							[ `x.show(${ ID })`, `x.show(${ ID })`, `x.show(${ ARGUMENT })` ],
							[ `<i id="${ ID }">`, `<i id="${ ATTRIBUTE }">`, `<i id="${ TEXT }">` ],
							[ '{~D:Record.Data.Name~} {~DJ:Record~}', '{~D:Record.Data.Name~} {~DJ:Record~}', '{~D:Record.Data.Name~} {~PRSP-Text:DJ:Record~}' ],
							[ '<i title="{~D:Record.Label~}" class=\'{~D:Record.Label~}\'>{~D:Record.Label~}</i>', '<i title="{~PRSP-Attribute:D:Record.Label~}" class=\'{~PRSP-Attribute:D:Record.Label~}\'>{~D:Record.Label~}</i>' ],
						])
					{
						const [ tmpTemplate ] = fTemplates([ { Hash: 'Own', Template: tmpBefore } ]);
						Expect(tmpTemplate.Template).to.equal((tmpEscaped && tmpWithOption) || tmpWithout, tmpBefore);
					}
					// The form of 1.28.1 writes the whole record of the page as JSON. An app can have a copy of it.
					Expect(fTemplates([ { Hash: 'PRSP-Filter-Base-Form', Template: '<b>{~DJ:Record~}</b>' } ])[0].Template).to.equal('<b>{~PRSP-Text:DJ:Record~}</b>');
					// One of the app's own in the place of one of the module's is the app's own.
					Expect(fTemplates([ { Hash: 'PRSP-Filter-Base-Template', Template: '<i title="{~D:Record.Label~}"></i>' } ])[0].Template).to.equal('<i title="{~PRSP-Attribute:D:Record.Label~}"></i>');
					// What has no text in it takes nothing from the template that is there under its name.
					pPict.TemplateProvider.addTemplate('Own-Before', 'before');
					Expect(fTemplates([ { Hash: 'Own-Before' } ])).to.deep.equal([ { Hash: 'Own-Before' } ]);
					Expect(pPict.TemplateProvider.getTemplate('Own-Before')).to.equal('before');
				}));

			test(
				`${ tmpWith }: the templates of the module's own filter views are as they are in the module, also in a view of the app's own with a copy of them`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const libViews = require('../source/views/filters/index.js');
					const OWN = { Hash: 'Own-Attribute', Template: '<i title="{~D:Record.Label~}"></i>' };
					const fTexts = (pTemplates) => (pTemplates || []).map((pTemplate) => [ pTemplate.Hash, pTemplate.Template ]);
					// The option changes one of them, which shows a whole filter.
					const fDrawn = (pTemplates) => fTexts(pTemplates).map(([ pHash, pText ]) => [ pHash, tmpEscaped ? pText.replace('{~DJ:Record~}', '{~PRSP-Text:DJ:Record~}') : pText ]);
					for (const [ tmpName, libView ] of Object.entries(libViews).filter(([ , pView ]) => pView.default_configuration))
					{
						const tmpOwn = JSON.parse(JSON.stringify(libView.default_configuration));
						tmpOwn.Templates = (tmpOwn.Templates || []).concat([ OWN ]);
						const tmpTemplates = fTexts(pPict.addView(`PRSP-FilterType-Copy-${ tmpName }`, tmpOwn, class extends libView {}).options.Templates);
						Expect(tmpTemplates.slice(0, -1)).to.deep.equal(fDrawn(libView.default_configuration.Templates), tmpName);
						Expect(tmpTemplates.pop()).to.deep.equal([ OWN.Hash, '<i title="{~PRSP-Attribute:D:Record.Label~}"></i>' ], tmpName);
						Expect(fTexts(pPict.views[`PRSP-FilterType-${ tmpName }`].options.Templates)).to.deep.equal(fDrawn(libView.default_configuration.Templates), tmpName);
					}
					Expect(OWN.Template).to.equal('<i title="{~D:Record.Label~}"></i>', 'The template of the app itself does not change.');
				}));

			test(
				`${ tmpWith }: a quote in a text of a link does not end an attribute in a template of the app's own`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const libBase = pPict.views['PRSP-FilterType-Base'].constructor;
					const OWN = (pTag) => `<a class="own" title="{~${ pTag }~}" data-name='{~${ pTag }~}' data-address="{[${ pTag.slice(2) }]}">x</a>`;
					pPict.addView('PRSP-FilterType-Own', { Templates: [ { Hash: 'Own-Attributes', Template: OWN('D:Record.Value') } ] }, class extends libBase { getFilterFormTemplate() { return 'Own-Attributes'; } });
					pPict.providers['RSP-Provider-Book'].options.FieldFilterClauses.IDAuthor.push(Object.assign({}, OWN_LINK_CLAUSE, { ClauseKey: 'OwnQuoted', ExternalRecordDisplayTemplate: OWN('D:Record.Data.Name') }));
					for (const [ tmpText, tmpShown ] of [ [ 'a" onmouseover="pwned()" b="' ], [ 'a\' onmouseover=\'pwned()\' b=\'' ], [ 'Smith & Sons "Ltd"' ], [ 'a > b' ], [ 'x &#34; y', `x ${ AMP }#34; y` ], [ '"><img src=x>', `">${ LT }img src=x>` ] ])
					{
						pPict.Bundle._ActiveFilterState = {};
						await openLink(pPict,
							[
								Object.assign({}, TITLE_CLAUSE, { FilterRenderType: 'Own', Value: tmpText }),
								Object.assign({}, OWN_LINK_CLAUSE, { ClauseKey: 'OwnQuoted', ExternalRecordDisplayTemplate: OWN('D:Record.Data.Name'), Hash: 'Link-1', RecordSet: 'Book', Values: [ 7 ], SelectedValues: [ { IDAuthor: 7, Name: tmpText } ] }),
							]);
						await until(() => document.querySelectorAll('.prsp-filter a.own').length === 2, 'The two templates');
						for (const tmpElement of document.querySelectorAll('.prsp-filter a.own'))
						{
							Expect(tmpElement.getAttributeNames()).to.deep.equal([ 'class', 'title', 'data-name', 'data-address' ], tmpText);
							Expect([ tmpElement.title, tmpElement.dataset.name, tmpElement.dataset.address, tmpElement.textContent ]).to.deep.equal([ tmpShown || tmpText, tmpShown || tmpText, tmpShown || tmpText, 'x' ]);
						}
						document.getElementById('PRSP_Container').innerHTML = '';
					}
					// The name of a record that somebody chooses on the page is from the API. With the option on, that is text.
					await openLink(pPict, [ Object.assign({}, OWN_LINK_CLAUSE, { ClauseKey: 'OwnQuoted', ExternalRecordDisplayTemplate: OWN('D:Record.Data.Name'), Hash: 'Link-2', RecordSet: 'Book', Values: [ 7 ], SelectedValues: [ { IDAuthor: 7, Name: 'x' } ] }) ]);
					pPict.providers['RSP-Provider-Book'].getFilterClauses()[0].SelectedValues[0].Name = 'R&amp;D';
					pPict.views['PRSP-Filters'].render('PRSP_Renderable_Filters', undefined, { RecordSet: 'Book', ViewContext: 'List' });
					Expect(document.querySelector('.prsp-filter a.own').title).to.equal(tmpEscaped ? 'R&amp;D' : 'R&D');
				}));

			test(
				`${ tmpWith }: a chosen record is taken out only when its own ID is asked for`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					// Several IDs that look alike as markup.
					const tmpIDs = [ 'O\'Neil', 'O&#39;Neil', 'O&#x27;Neil', '\');pwned();(\'', 7 ];
					const tmpOnPage = [ 'O\'Neil', `O${ AMP }#39;Neil`, `O${ AMP }#x27;Neil`, '\');pwned();(\'', 7 ];
					for (const tmpIndex of tmpIDs.keys())
					{
						pPict.Bundle._ActiveFilterState = {};
						await openLink(pPict, [ Object.assign({}, OWN_NAME_CLAUSE, { Hash: `Name-${ tmpIndex }`, RecordSet: 'Book', Values: tmpIDs, SelectedValues: tmpIDs.map((pID) => ({ IDAuthor: pID, Name: 'Someone' })) }) ]);
						const fButtons = () => document.querySelectorAll('.prsp-filter [onclick*=handleRemove]');
						await until(() => fButtons().length === tmpIDs.length, 'The chosen records');
						Expect(pPict.Bundle._ActiveFilterState.Book.FilterClauses[0].Values).to.deep.equal(tmpOnPage);
						click(pPict, fButtons()[tmpIndex]);
						Expect(pPict.Bundle._ActiveFilterState.Book.FilterClauses[0].Values).to.deep.equal(tmpOnPage.filter((pID, pPosition) => pPosition !== tmpIndex), String(tmpIDs[tmpIndex]));
						document.getElementById('PRSP_Container').innerHTML = '';
					}
				}));

			test(
				`${ tmpWith }: a value in a list to choose from is text when it comes with a link${ tmpEscaped ? '' : ', and what it was before when a record has it' }`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const tmpFromLink = `<i class="foreign">${ HOSTILE_TEXT }</i>`;
					const tmpShown = `${ LT }i class="foreign">${ HOSTILE_VALUE }${ LT }/i>`;
					const tmpFromApi = '<i class="from-api">x</i>';
					const fClause = (pMore) => Object.assign({}, TITLE_CLAUSE, { Type: 'DistinctSelectedValueList', ClauseKey: 'List', FilterByColumn: 'Genre' }, pMore);
					sinon.stub(ROWS.Book[1], 'Genre').value(tmpFromApi);
					await openLink(pPict, [ fClause({ Values: [ tmpFromLink ] }) ]);
					const fTexts = () => Array.from(document.querySelectorAll('.prsp-filter-distinct-option span')).map((pOption) => pOption.textContent);
					// The answer can be faster here than the page, which then draws the list without it.
					await until(() => pPict.providers['RSP-Provider-Book']._scopeDistinctCache?.Genre, 'The values');
					pPict.views['PRSP-FilterType-DistinctSelectedValueList']._reRenderClause('_ActiveFilterState[`Book`].FilterClauses[0]', 'Title-1');
					Expect(fTexts().length).to.equal(4);
					Expect(fTexts()).to.include(tmpShown).and.to.include(tmpEscaped ? tmpFromApi : 'x');
					Expect(document.querySelectorAll('.prsp-filter .foreign, .prsp-filter img').length).to.equal(0);
					Expect(document.querySelectorAll('.prsp-filter .from-api').length).to.equal(tmpEscaped ? 0 : 1);
					// The link can also bring the list itself, in more shapes than one.
					pPict.providers.RecordSetRouter.navigate('/PSRS/Author/List');
					await until(() => document.getElementById('PRSP_Container').textContent.includes('Text for an ID'), 'The other list');
					await openLink(pPict, [ fClause({ Options: [ tmpFromLink, [ '<i class="foreign"', 'x>' ], { Text: '<i class="foreign">' } ] }) ]);
					Expect(fTexts()).to.deep.equal([ tmpShown, `${ LT }i class="foreign",x>`, '[object Object]' ]);
					Expect(document.querySelectorAll('.prsp-filter .foreign, .prsp-filter img').length).to.equal(0);
					// What is chosen from it is in it once, and so is what is chosen twice.
					await openLink(pPict, [ fClause({ Options: [ tmpFromLink, 'b' ], Values: [ tmpFromLink, '<u>', '<u>' ] }) ]);
					Expect(fTexts()).to.deep.equal([ tmpShown, 'b', `${ LT }u>` ]);
					const fChecked = () => Array.from(document.querySelectorAll('.prsp-filter-distinct-option input')).map((pBox) => pBox.checked);
					Expect(fChecked()).to.deep.equal([ true, false, true ]);
					pPict.views['PRSP-FilterType-DistinctSelectedValueList'].toggleOption(null, '_ActiveFilterState[`Book`].FilterClauses[0]', 'Title-1', 0);
					Expect(pPict.Bundle._ActiveFilterState.Book.FilterClauses[0].Values).to.deep.equal([ `${ LT }u>`, `${ LT }u>` ]);
					Expect(fChecked()).to.deep.equal([ false, false, true ]);
					// What is chosen can also be no list at all.
					await openLink(pPict, [ fClause({ Options: [ 'a', 'b' ], Values: { a: 'a' } }) ]);
					Expect([ fTexts(), fChecked() ]).to.deep.equal([ [ 'a', 'b' ], [ false, false ] ]);
					// What is in the app's own list is drawn as before, also beside a value from the link.
					const tmpOwnValue = '<i class="own-value">Own</i>';
					pPict.providers['RSP-Provider-Book'].options.FieldFilterClauses.Genre.push(fClause({ ClauseKey: 'OwnList', Options: [ tmpOwnValue ] }));
					pPict.providers.RecordSetRouter.navigate('/PSRS/Author/List');
					await until(() => document.getElementById('PRSP_Container').textContent.includes('Text for an ID'), 'The other list');
					await openLink(pPict, [ fClause({ ClauseKey: 'OwnList', Options: [ tmpOwnValue ], Values: [ tmpFromLink ] }) ]);
					Expect(fTexts()).to.deep.equal([ tmpEscaped ? tmpOwnValue : 'Own', tmpShown ]);
					Expect(document.querySelectorAll('.prsp-filter .foreign, .prsp-filter img').length).to.equal(0);
					Expect(pPict.AppData.called).to.equal(0);
				}));

			test(
				`${ tmpWith }: a value that a link has chosen in a list is the one of the list that it looks like`,
				() => withApp(tmpSettings, async (pPict, pAsked) =>
				{
					const tmpValue = 'A <b>bold</b> one';
					sinon.stub(ROWS.Book[1], 'Genre').value(tmpValue);
					await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Type: 'DistinctSelectedValueList', ClauseKey: 'List', FilterByColumn: 'Genre', Values: [ tmpValue, 'Essay' ] }) ]);
					await until(() => pPict.providers['RSP-Provider-Book']._scopeDistinctCache?.Genre, 'The values');
					const tmpView = pPict.views['PRSP-FilterType-DistinctSelectedValueList'];
					const PLACE = '_ActiveFilterState[`Book`].FilterClauses[0]';
					tmpView._reRenderClause(PLACE, 'Title-1');
					const fBoxes = () => Array.from(document.querySelectorAll('.prsp-filter-distinct-option input'));
					Expect(fBoxes().length).to.equal(3, 'It is in the list once.');
					const fClause = () => pPict.Bundle._ActiveFilterState.Book.FilterClauses[0];
					const fChosen = () => fBoxes().filter((pBox) => pBox.checked).length;
					const fAsks = async () =>
					{
						pAsked.length = 0;
						await pPict.providers['RSP-Provider-Book'].getRecords({ Entity: 'Book', RecordSet: 'Book' });
						return Array.from(pAsked[0].matchAll(/Genre~EQ~([^~]+)/g)).map((pMatch) => decodeURIComponent(pMatch[1]));
					};
					Expect(fChosen()).to.equal(2);
					Expect(fClause().Values).to.deep.equal([ `A ${ LT }b>bold${ LT }/b> one`, 'Essay' ]);
					Expect(await fAsks()).to.deep.equal([ tmpValue, 'Essay' ]);
					// Out of the choice, and into it again. From the list it is what the records have.
					const tmpIndex = fBoxes().findIndex((pBox) => pBox.closest('.prsp-filter-distinct-option').textContent.includes('bold'));
					tmpView.toggleOption(null, PLACE, 'Title-1', tmpIndex);
					Expect(fClause().Values).to.deep.equal([ 'Essay' ]);
					Expect([ fBoxes().length, fChosen() ]).to.deep.equal([ 3, 1 ]);
					tmpView.toggleOption(null, PLACE, 'Title-1', tmpIndex);
					Expect(fClause().Values).to.deep.equal([ 'Essay', tmpValue ]);
					Expect(fChosen()).to.equal(2);
					Expect(await fAsks()).to.deep.equal([ 'Essay', tmpValue ]);
				}));

			test(
				`${ tmpWith }: the column of a linked record that a link asks for is a name`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					await openLink(pPict, [ Object.assign({}, OWN_LINK_CLAUSE, { ClauseKey: 'Foreign', Label: 'Author (found)', ExternalFilterTableLookupColumn: 'toString()', Hash: 'Author-1', RecordSet: 'Book' }) ]);
					Expect(document.querySelector('.prsp-filter th').textContent).to.equal('Author (found)');
					document.querySelector('.prsp-filter input[id$=_Search_Value]').value = 'Text';
					click(pPict, document.querySelector('.prsp-filter [id$=_Button_Search]'));
					await until(() => document.querySelector('.prsp-filter [onclick*=handleAdd]'), 'The linked record');
					Expect(document.querySelector('.prsp-filter [onclick*=handleAdd]').getAttribute('onclick')).to.not.include('object Object');
				}));

			test(
				`${ tmpWith }: a column that a link gives for the join to another record is a name`,
				() => withApp(tmpSettings, async (pPict, pAsked) =>
				{
					const tmpClause =
					{
						ClauseKey: 'Foreign', FilterKey: 'IDAuthor', Type: 'InternalJoinStringMatch', Label: 'Author', RemoteTable: 'Author', ExternalFilterByColumns: [ 'Name' ], CoreConnectionColumn: 'IDAuthor',
						JoinInternalConnectionColumn: 'IDAuthor', JoinExternalConnectionColumn: 'IDAuthor^AppData.call()', Value: 'Text', Hash: 'Author-1', RecordSet: 'Book',
					};
					await openLink(pPict, [ tmpClause ]);
					await until(() => pAsked.some((pURL) => pURL.startsWith('/1.0/Authors/')), 'The request for the authors');
					await new Promise((fResolve) => setTimeout(fResolve, 50));
					Expect(pPict.AppData.called).to.equal(0);
				}));

			test(
				`${ tmpWith }: a search among the values that the records have ${ tmpEscaped ? 'leaves out one that is a template' : 'evaluates a template in one of them' }`,
				() => withApp(tmpSettings, async (pPict, pAsked) =>
				{
					await openLink(pPict, [ Object.assign({}, OWN_SCOPED_CLAUSE, { Hash: 'Scoped-1', RecordSet: 'Book' }) ]);
					await new Promise((fResolve) => pPict.providers['RSP-Provider-Book'].getRecordSetColumnDistinct('Code', fResolve));
					document.querySelector('#PRSP_Filter_Scoped-1_Search_Value').value = '7';
					pPict.AppData.called = 0;
					pPict.views['PRSP-FilterType-InternalJoinSelectedValueList'].performSearch(null, '_ActiveFilterState[`Book`].FilterClauses[0]', 'Scoped-1');
					await until(() => document.querySelector('button[onclick*="handleAdd"]'), 'The loan that was found');
					const tmpSearch = pAsked.filter((pURL) => pURL.startsWith('/1.0/Loans/FilteredTo/')).pop();
					Expect(tmpSearch).to.include(`FBL~Code~INN~${ tmpEscaped ? `b,${ encodeURIComponent('b & {c}') }` : 'CALLED,b,b & {c}' }~`);
					Expect(pPict.AppData.called > 0).to.equal(!tmpEscaped);
				}));

			test(
				`${ tmpWith }: a key in a JSON column ${ tmpEscaped ? 'opens, whatever it is' : 'ends the script of its button' }`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					for (const tmpAction of [ 'View', 'Edit' ])
					{
						pPict.providers.RecordSetRouter.navigate(`/PSRS/Book/${ tmpAction }/book-1`);
						await until(() => document.querySelector('.pict-oe-row'), 'The JSON column');
						await until(() => pPict.views['Pict-Input-ObjectEditor-Book-Extra'], 'The view of the JSON column');
						const tmpView = pPict.views['Pict-Input-ObjectEditor-Book-Extra'];
						// Once as the page draws it first, and then as the editor draws itself again.
						Expect(Array.from(document.querySelectorAll('.pict-oe-row [onclick]')).some((pButton) => pButton.getAttribute('onclick').includes('pwned'))).to.equal(!tmpEscaped);
						tmpView.collapseAll();
						for (const tmpKey of [ HOSTILE_KEY, 'o\'neill' ])
						{
							const fRows = () => Array.from(document.querySelectorAll('.pict-oe-row'));
							const tmpBefore = fRows().length;
							const tmpToggle = fRows().find((pRow) => pRow.getAttribute('data-path') === tmpKey).querySelector('.pict-oe-toggle');
							if (tmpEscaped)
							{
								click(pPict, tmpToggle);
								Expect(fRows().length).to.equal(tmpBefore + 1);
							}
							else
							{
								Expect(() => click(pPict, tmpToggle)).to.throw();
							}
						}
						document.getElementById('PRSP_Container').innerHTML = '';
					}
				}));

			test(
				`${ tmpWith }: a list under a key with a quote ${ tmpEscaped ? 'can be put in another order' : 'has buttons that do nothing' }, in a JSON column`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					pPict.providers.RecordSetRouter.navigate('/PSRS/Book/Edit/book-1');
					await until(() => document.querySelector('.pict-oe-row') && pPict.views['Pict-Input-ObjectEditor-Book-Extra'], 'The JSON column');
					pPict.views['Pict-Input-ObjectEditor-Book-Extra'].expandAll();
					const fNames = () => Array.from(document.querySelectorAll('.pict-oe-row')).map((pRow) => /Ann|Bob/.exec(pRow.textContent)?.[0]).filter(Boolean);
					Expect(fNames()).to.deep.equal([ 'Ann', 'Bob' ]);
					const fMoveDown = () => click(pPict, document.querySelector('.pict-oe-row [onclick*=moveArrayElementDown]'));
					if (!tmpEscaped)
					{
						Expect(fMoveDown).to.throw();
						return;
					}
					fMoveDown();
					Expect(fNames()).to.deep.equal([ 'Bob', 'Ann' ]);
				}));

			test(
				`${ tmpWith }: a key in a JSON column ${ tmpEscaped ? 'stays out of' : 'gets into' } the scripts of a form of the app's own`,
				() => withApp(Object.assign(
					{
						Manifests: { OwnPage: ownForm('OwnPage', 'BookDetails', { Descriptors: { 'BookDetails.Title': { Name: 'Title', Hash: 'OwnTitle', PictForm: { Row: '1', Section: 'OwnPage', Group: 'OwnPage' } } } }), OwnTab: ownForm('OwnTab', 'BookDetails'), OwnBoard: ownForm('OwnBoard', 'PSRS-Dashboard-Data[0]', { WithRecordsetData: true }), OwnNew: ownForm('OwnNew', 'BookDetails') },
						DefaultRecordSetConfigurations:
						[
							buildRecordSet('Book',
								{
									RecordSetReadManifestOnly: true, RecordSetReadDefaultManifestView: 'OwnPage', RecordSetReadManifestsView: [ 'OwnPage' ],
									ReadLayout: 'Tab', RecordSetReadTabs: [ { Type: 'Manifest', Manifest: 'OwnTab', Title: 'More' } ],
									RecordSetDashboardManifestOnly: true, RecordSetDashboardDefaultManifest: 'OwnBoard', RecordSetDashboardManifests: [ 'OwnBoard' ],
									RecordSetCreateManifestOnly: true, RecordSetCreateDefaultManifest: 'OwnNew', RecordSetCreateManifests: [ 'OwnNew' ],
								}),
						],
					}, tmpSettings), async (pPict) =>
				{
					// The first page of a visit draws the form of a tab along with its own. A later one draws it by itself.
					for (const [ tmpPage, tmpForm ] of [ [ 'Dashboard', 'OwnBoard' ], [ 'View/book-1', 'OwnTab' ], [ 'Create', 'OwnNew' ] ])
					{
						pPict.providers.RecordSetRouter.navigate(`/PSRS/Book/${ tmpPage }`);
						if (tmpPage === 'Create')
						{
							// A new record has no keys yet, so the app puts some there.
							await until(() => document.querySelector(`[id*="ObjectEditor"][id*="${ tmpForm }"]`), tmpForm);
							pPict.AppData.BookDetails.Extra = JSON.parse(JSON.stringify(ROWS.Book[0].Extra));
							pPict.views[`PictSectionForm-${ tmpForm }`].marshalToView();
						}
						const fButtons = () => Array.from(document.querySelectorAll(`[id*="ObjectEditor"][id*="${ tmpForm }"] .pict-oe-row [onclick]`));
						await until(() => fButtons().length > 0, tmpForm);
						Expect(fButtons().some((pButton) => pButton.getAttribute('onclick').includes('pwned'))).to.equal(!tmpEscaped, tmpForm);
					}
				}));

			test(
				`${ tmpWith }: the GUID in a link to a record that is not there is text on the page`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					// What is in front of it would end a comment.
					const tmpGUID = `-->--!>${ HOSTILE_TEXT }`;
					for (const tmpPage of [ 'View', 'ViewDeleted', 'Edit' ])
					{
						document.getElementById('PRSP_Container').innerHTML = '';
						pPict.providers.RecordSetRouter.navigate(`/PSRS/Author/${ tmpPage }/${ encodeURIComponent(tmpGUID) }`);
						await until(() => document.querySelector('h1.prsp-read-title'), 'The heading of the page');
						Expect(document.querySelector('h1.prsp-read-title').textContent).to.include(tmpGUID);
						Expect(document.querySelectorAll('img').length).to.equal(0);
						Expect(pPict.AppData.called).to.equal(0);
					}
				}));

			test(
				`${ tmpWith }: nothing in the data of a view that has no template of its own ends the comment that is there in its place`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const libBaseView = require('../source/views/RecordSet-RecordBaseView.js');
					pPict.addView('Own-Empty', { ViewIdentifier: 'Own-Empty' }, class extends libBaseView {});
					const tmpRecord = { Name: 'A --> B <i class="foreign">C</i> --!> D' };
					document.getElementById('PRSP_Container').innerHTML = pPict.parseTemplateByHash('PRSP-Base-View-Template', tmpRecord);
					Expect(document.querySelectorAll('.foreign').length).to.equal(0);
					const tmpComments = Array.from(document.getElementById('PRSP_Container').childNodes).filter((pNode) => pNode.nodeType === 8).map((pNode) => pNode.nodeValue.split('```'));
					Expect(tmpComments.filter((pParts) => pParts.length > 1).map((pParts) => JSON.parse(pParts[1].replace('json', '')))).to.deep.equal([ tmpRecord ]);
				}));

			test(
				`${ tmpWith }: ${ tmpEscaped ? 'a record page has no comment with its data' : 'the comment with the data of a record page has all of it, and nothing in it ends the comment' }`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const tmpTitle = 'A --> B <img src=x> --!> C';
					sinon.stub(ROWS.Book[1], 'Title').value(tmpTitle);
					sinon.stub(ROWS.Author[0], 'Name').value(tmpTitle);
					// One page with tabs, one without.
					for (const [ tmpAddress, tmpField ] of [ [ 'Book/View/book-2', 'Title' ], [ 'Author/View/author-7', 'Name' ], [ 'Author/Edit/author-7', 'Name' ] ])
					{
						document.getElementById('PRSP_Container').innerHTML = '';
						pPict.providers.RecordSetRouter.navigate(`/PSRS/${ tmpAddress }`);
						await until(() => document.querySelector('h1.prsp-read-title'), 'The heading of the page');
						const tmpComments = [];
						const tmpWalker = document.createTreeWalker(document.getElementById('PRSP_Container'), 128);
						while (tmpWalker.nextNode())
						{
							tmpComments.push(tmpWalker.currentNode.nodeValue.trim());
						}
						const tmpData = tmpComments.filter((pComment) => pComment.startsWith('{')).map((pComment) => JSON.parse(pComment));
						Expect(tmpData.map((pPage) => pPage.Record[tmpField])).to.deep.equal(tmpEscaped ? [] : [ tmpTitle ], tmpAddress);
						// Without the option, the heading has what the record says as it was before.
						Expect(document.querySelectorAll('img').length).to.equal(tmpEscaped ? 0 : 1, tmpAddress);
					}
					// The rest of the two templates is as the module has it.
					const tmpOfTheModule = require('../source/views/read/RecordSet-Read.js').default_configuration.Templates;
					const fPages = () => [ 'PRSP-Read-Basic-Template', 'PRSP-Read-Tab-Template' ].map((pHash) => [ pPict.TemplateProvider.getTemplate(pHash), tmpOfTheModule.find((pTemplate) => pTemplate.Hash === pHash).Template ]);
					const fWithout = (pText) => pText.replace(/<!--\s*\{~DJ:Record~\}\s*-->/, () => '');
					for (const [ tmpNow, tmpModule ] of fPages())
					{
						Expect(tmpModule).to.not.equal(fWithout(tmpModule));
						Expect(tmpNow).to.equal(tmpEscaped ? fWithout(tmpModule) : tmpModule.replace('DJ:Record', 'PRSP-Comment:DJ:Record'));
					}
					// The option can also be turned on while the app runs.
					pPict.settings.RecordSetEscapeText = true;
					document.getElementById('PRSP_Container').innerHTML = '';
					pPict.providers.RecordSetRouter.navigate('/PSRS/Author/View/author-7');
					await until(() => document.querySelector('h1.prsp-read-title'), 'The heading of the page');
					fPages().forEach(([ pNow, pModule ]) => Expect(pNow).to.equal(fWithout(pModule)));
					// An app can have a record page of its own, without all of the module's templates.
					delete pPict.TemplateProvider.templates['PRSP-Read-Tab-Template'];
					document.getElementById('PRSP_Container').innerHTML = '';
					pPict.providers.RecordSetRouter.navigate('/PSRS/Author/Edit/author-7');
					await until(() => document.querySelector('h1.prsp-read-title'), 'The heading of the page');
					Expect(pPict.TemplateProvider.templates).to.not.have.property('PRSP-Read-Tab-Template');
				}));

			test(
				`${ tmpWith }: a message with the server's words is ${ tmpEscaped ? 'never markup' : 'shown the way the app has its toasts' }`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const tmpToasts = [];
					pPict.views['Pict-Section-Modal'] = { toast: (pText, pOptions) => tmpToasts.push([ pText, pOptions ]) };
					pPict.views['RSP-RecordSet-Read']._toastFailure('Not saved', new Error('<b>no</b>'));
					pPict.views['RSP-RecordSet-BulkDelete']._toast('<b>no</b>', 'error');
					Expect(tmpToasts.length).to.equal(2);
					Expect(tmpToasts.map(([ , pOptions ]) => pOptions.allowHTML)).to.deep.equal(tmpEscaped ? [ false, false ] : [ undefined, undefined ]);
				}));
		}

		[ false, true ].forEach((pEscaped) => suite
		(
			`a link and the filters of the app, ${ pEscaped ? 'with' : 'without' } RecordSetEscapeText`,
			() =>
			{
				/**
				 * @param {any} pPict
				 * @param {any} pClauses
				 * @param {string} [pRecordSet]
				 */
				const fOpen = async (pPict, pClauses, pRecordSet) => pPict.views['PRSP-Filters'].deserializeFilterExperience(await linkTo(pPict, pClauses), (pRecordSet === undefined) ? 'Book' : pRecordSet);

				test(
					`a link with nothing but text in it comes out as it went in${ pEscaped ? '' : ', and the schema is not asked for because of it' }`,
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						const tmpAsked = sinon.spy(pPict.providers['RSP-Provider-Book'], 'getRecordSchema');
						let tmpLinks = 0;
						const fLink = (pClauses) => { tmpLinks++; return fOpen(pPict, pClauses); };
						const tmpClauses =
						[
							Object.assign({}, TITLE_CLAUSE, { Label: 'Title (any) & more, 5% off: #1 / 2 = x?', Value: '\u00C7a va, 10:30 - 1.5 / 2 + a_b \u65E5\u672C', QuickFilter: true, QuickFilterKey: 'Quick-Title' }),
							Object.assign({}, OWN_DATE_CLAUSE, { Values: { Start: '2026-01-01', End: '2026-12-31T23:59' }, More: { Deep: [ 5, null, true, '\u00DC' ] } }),
							Object.assign({}, OWN_LINK_CLAUSE, { Values: [ 7, null, true ], SelectedValues: [ { IDAuthor: 7, Name: 'Someone' } ] }),
							// The filters that this module makes for a linked record say that there is none of these.
							Object.assign({}, OWN_LINK_CLAUSE, { EntityListEntryTemplate: null, OptionLabels: null }),
							Object.assign({}, TITLE_CLAUSE, { FilterRenderType: 'Dots', Value: 'red' }),
						].filter((pClause) => !pEscaped || !('OptionLabels' in pClause));
						Expect(await fLink(tmpClauses)).to.deep.equal(tmpClauses);
						// Quotes, brackets and the like in a text to look for are text too.
						for (const tmpText of
							[
								'a > b', '5" x', 'O\'Neil', 'R&D', 'AT&T', 'Smith & Co', 'a=1&b=2', '(a)', 'a;', '50%', 'a: b', 'a { b }', '{brace}', 'a [b]', 'R & D (new) 50% ~ #1 \\ ^ `', 'two\nlines', '<2mm', 'a < b', '<=5', '${amount}',
								'see javascript: x', '[1,2]', '{"Name":"x","List":[1,"O\'Neil"]}', '\uFF1Cb\uFF1E',
							])
						{
							const tmpClause = Object.assign({}, TITLE_CLAUSE, { Value: tmpText });
							Expect(await fLink([ tmpClause ])).to.deep.equal([ tmpClause ], tmpText);
						}
						// The filters that are on count too, whatever is in them.
						const tmpMade = Object.assign({}, TITLE_CLAUSE, { ClauseKey: 'Made', Label: '<b>Made</b>', PictForm: { InputType: 'HTML' }, Value: HOSTILE_TEXT });
						pPict.Bundle._ActiveFilterState = { Book: { FilterClauses: [ null, tmpMade ] } };
						Expect(await fLink([ tmpMade ])).to.deep.equal([ tmpMade ]);
						Expect(tmpAsked.callCount).to.equal(pEscaped ? tmpLinks : 0);
						// What the app could have in a filter of a column does, and so does a template.
						for (const tmpMore of [ { Label: '<i>' }, { Hash: 'a b' }, { ExternalRecordDisplayTemplate: '<i>' }, { Value: 'a {~' }, { Value: 'a {[' }, { Value: '<b>' }, { Value: 'R&#68;' }, { Values: { 'a"b': 1 } }, { Type: 'NumericMatch', Value: '<5' }, { FilterRenderType: 'Dots', Value: '(' } ])
						{
							tmpAsked.resetHistory();
							await fLink([ Object.assign({}, TITLE_CLAUSE, tmpMore) ]);
							Expect(tmpAsked.callCount).to.equal(1, JSON.stringify(tmpMore));
						}
					}));

				test(
					`a link that says there are no filters ${ pEscaped ? 'turns off' : 'leaves on' } what is on`,
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						Expect(await fOpen(pPict, null)).to.deep.equal(pEscaped ? [] : null);
						await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: 'Plain' }) ]);
						await until(() => document.querySelectorAll('#PRSP_Container tbody a[data-prsp-default]').length === 1, 'The record');
						document.getElementById('PRSP_Container').innerHTML = '';
						pPict.providers.RecordSetRouter.navigate(`/PSRS/Book/List/FilterExperience/${ encodeURIComponent(await linkTo(pPict, null)) }`);
						await until(() => document.querySelectorAll('#PRSP_Container tbody a[data-prsp-default]').length > 0, 'The list');
						Expect(document.querySelectorAll('#PRSP_Container tbody a[data-prsp-default]').length).to.equal(pEscaped ? 3 : 1);
						Expect(pPict.Bundle._ActiveFilterState.Book.FilterClauses.map((pClause) => pClause.Value)).to.deep.equal(pEscaped ? [] : [ 'Plain' ]);
					}));

				test(
					'a text for a filter with a view of the app\'s own can be any text, unless all filters of the app\'s with that view look for a date or a number',
					() => withApp(
						{
							RecordSetEscapeText: pEscaped,
							DefaultRecordSetConfigurations:
							[
								buildRecordSet('Book', { FieldFilterClauses: { Genre:
									[
										Object.assign({}, OWN_CLAUSE, { FilterRenderType: 'Stars' }), Object.assign({}, OWN_DATE_CLAUSE, { FilterKey: 'Genre', FilterRenderType: 'Stars' }),
										Object.assign({}, OWN_DATE_CLAUSE, { FilterKey: 'Genre', FilterRenderType: 'Bars' }), Object.assign({}, OWN_DATE_CLAUSE, { FilterKey: 'Genre', CustomFilterViewHash: 'Bars' }),
										Object.assign({}, OWN_DATE_CLAUSE, { FilterKey: 'Genre', FilterRenderType: 'Stars', CustomFilterViewHash: 'Exact' }), Object.assign({}, OWN_CLAUSE, { FilterRenderType: 'FiscalDateRange' }),
										{ ClauseKey: 'Mine', FilterKey: 'Genre', Type: 'Mine', Label: 'Mine' }, Object.assign({}, OWN_DATE_CLAUSE, { FilterKey: 'Genre', FilterRenderType: 'ExternalJoinStringRange' }),
									] } }),
								// Two that only filters of this record set have, and one that is for a date in the other one.
								buildRecordSet('Author', { FieldFilterClauses: { Name: [ 'Suns', 'Moons', 'Bars' ].map((pView) => Object.assign({}, (pView === 'Suns') ? OWN_DATE_CLAUSE : OWN_CLAUSE, { FilterKey: 'Name', FilterRenderType: pView })) } }),
							],
						}, async (pPict) =>
						{
							pPict.providers['RSP-Provider-Broken'] = { getConfiguredFilterClauses: () => { throw new Error('not yet'); }, getFilterSchema: () => { throw new Error('not yet'); } };
							const fValue = async (pMore) => (await fOpen(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: '<i>' }, pMore) ]))[0].Value;
							const TEXT_TYPES = [ 'Match', 'Range', 'SelectedValue', 'SelectedValueList', 'StringMatch', 'StringRange', 'InternalJoinStringMatch', 'InternalJoinStringRange', 'InternalJoinSelectedValue', 'InternalJoinSelectedValueList', 'ExternalJoinStringMatch', 'ExternalJoinStringRange', 'ExternalJoinSelectedValue', 'ExternalJoinSelectedValueList', 'DistinctSelectedValueList', 'RawFilter' ];
							const tmpExact = { FilterRenderType: 'Stars', CustomFilterViewHash: 'Exact' };
							for (const tmpText of TEXT_TYPES.map((pType) => ({ Type: pType })).concat([ {}, { FilterRenderType: 'Stars' }, { FilterRenderType: 'Dots' }, { FilterRenderType: 'Moons' }, { CustomFilterViewHash: 'Any-View' }, tmpExact, { FilterRenderType: 'FiscalDateRange' }, { FilterRenderType: 'NumericRangeOfWords' }, { Type: 'Mine' }, { Type: 'Other' }, { Type: undefined } ]))
							{
								Expect(await fValue(tmpText)).to.equal(`${ LT }i>`, JSON.stringify(tmpText));
							}
							// The second name counts as soon as the app has a view for the two of them.
							pPict.views['PRSP-FilterType-Stars-Exact'] = {};
							const NUMBER_TYPES = [ '', 'InternalJoin', 'ExternalJoin' ].flatMap((pJoin) => [ 'DateMatch', 'DateRange', 'NumericMatch', 'NumericRange', 'BooleanMatch' ].map((pType) => pJoin + pType));
							for (const tmpNumber of NUMBER_TYPES.map((pType) => ({ Type: pType })).concat([ { FilterRenderType: 'Bars' }, { FilterRenderType: 'Suns' }, { Type: 'Suns' }, { FilterRenderType: 'DateRange' }, { Type: 'DateRange', FilterRenderType: 'Dots' }, { Type: 'DateRange', CustomFilterViewHash: 'Bars' }, tmpExact, { FilterRenderType: 'Bars', CustomFilterViewHash: 'Bars' }, { Type: 'Bars' }, { FilterRenderType: 'Ba<rs' }, { Type: 'Date<Range' } ]))
							{
								Expect(await fValue(tmpNumber)).to.equal(asNumber('<i>'), JSON.stringify(tmpNumber));
							}
							Expect((await fOpen(pPict, [ Object.assign({}, OWN_DATE_CLAUSE, { Values: { '<i>': [ '<i>' ], Start: '2026-01-01' } }) ]))[0].Values).to.deep.equal({ [asNumber('<i>')]: [ asNumber('<i>') ], Start: '2026-01-01' });
						}));

				test(
					'a view that is only there since a link named it does not change what the filters of the app\'s count for',
					() => withApp({ RecordSetEscapeText: pEscaped, DefaultRecordSetConfigurations: [ buildRecordSet('Book', { FieldFilterClauses: { Genre: [ Object.assign({}, OWN_DATE_CLAUSE, { FilterKey: 'Genre', FilterRenderType: 'Bars', CustomFilterViewHash: 'Mine' }) ] } }) ] }, async (pPict) =>
					{
						const fValue = async (pMore) => (await fOpen(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: '1);pwned();(1' }, pMore) ]))[0].Value;
						for (const tmpIsThere of [ false, true ])
						{
							Expect('PRSP-FilterType-Bars-Mine' in pPict.views).to.equal(tmpIsThere);
							Expect(await fValue({ FilterRenderType: 'Bars' })).to.equal(asNumber('1);pwned();(1'));
							Expect(await fValue({ FilterRenderType: 'Bars', CustomFilterViewHash: 'Mine' })).to.equal(asNumber('1);pwned();(1'));
							await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Type: 'Bars-Mine', Value: `x ${ tmpIsThere }` }) ]);
						}
					}));

				test(
					'what a link left on the page is not the app\'s for the next link, and what somebody typed there is',
					() => withApp(
						{
							RecordSetEscapeText: pEscaped,
							DefaultRecordSetConfigurations: [ buildRecordSet('Book', { FieldFilterClauses: { Genre: [ Object.assign({}, OWN_DATE_CLAUSE, { FilterKey: 'Genre', FilterRenderType: 'Bars', Values: { Start: '{~D:AppData.own~}' } }) ] } }) ],
						}, async (pPict) =>
						{
							const tmpBars = Object.assign({}, OWN_DATE_CLAUSE, { FilterKey: 'Genre', FilterRenderType: 'Bars' });
							const fValues = async (pClauses) => (await fOpen(pPict, pClauses)).map((pClause) => pClause.Values || pClause.Value);
							// What a page does with the filters of the link that it was opened with.
							const fTurnOn = async (pClauses) => { pPict.Bundle._ActiveFilterState = { Book: { FilterClauses: await fOpen(pPict, pClauses) } }; };

							// A text that one filter may have, and another one may not. This one has no quote and no markup.
							await fTurnOn([ Object.assign({}, TITLE_CLAUSE, { Value: '1);pwned();(1' }) ]);
							Expect(activeValues(pPict)).to.deep.equal([ '1);pwned();(1' ]);
							Expect(await fValues([ Object.assign({}, tmpBars, { Values: { Start: '1);pwned();(1' } }) ])).to.deep.equal([ { Start: asNumber('1);pwned();(1') } ]);
							// Nor does it when the filter that has it looks for a text in the same setting, and is for the same column.
							await fTurnOn([ Object.assign({}, TITLE_CLAUSE, { Type: 'StringRange', Value: undefined, Values: { Start: '1);pwned();(1' } }) ]);
							Expect(await fValues([ Object.assign({}, tmpBars, { Values: { Start: '1);pwned();(1' } }) ])).to.deep.equal([ { Start: asNumber('1);pwned();(1') } ]);
							await fTurnOn([ Object.assign({}, TITLE_CLAUSE, { Value: HOSTILE_TEXT }), Object.assign({}, TITLE_CLAUSE, { Value: 'x' }) ]);
							const tmpActive = pPict.Bundle._ActiveFilterState.Book.FilterClauses;
							Expect(activeValues(pPict)).to.deep.equal([ HOSTILE_VALUE, 'x' ]);
							Expect(await fValues([ Object.assign({}, tmpBars, { Values: { Start: HOSTILE_TEXT } }), Object.assign({}, TITLE_CLAUSE, { Value: HOSTILE_TEXT }) ])).to.deep.equal([ { Start: HOSTILE_NUMBER }, HOSTILE_VALUE ]);

							// What somebody types there is the app's, for the same setting of a filter that looks for the same.
							tmpActive[1].Value = '<typed>';
							tmpActive.push(Object.assign({}, tmpBars, { Values: { Start: '<typed date>' } }));
							Expect(await fValues(tmpActive)).to.deep.equal([ HOSTILE_VALUE, '<typed>', { Start: '<typed date>' } ]);
							Expect(await fValues([ Object.assign({}, tmpBars, { Values: { Start: '<typed>' } }), Object.assign({}, TITLE_CLAUSE, { Value: '<typed date>' }) ])).to.deep.equal([ { Start: asNumber('<typed>') }, `${ LT }typed date>` ]);

							// A text there is not the name of a field, and the name of a field is not a text.
							await fTurnOn([ Object.assign({}, TITLE_CLAUSE, { Value: 'x\'(y)' }), Object.assign({}, TITLE_CLAUSE, { Value: { 'a\'b': 1 } }) ]);
							const tmpNames = pPict.Bundle._ActiveFilterState.Book.FilterClauses;
							tmpNames[1].Value['Width (mm)'] = 5;
							tmpNames[1].Value['<typed>'] = '<typed text>';
							const tmpLike = `\uFF07\u{E01EF}`;
							Expect(await fValues(
								[
									Object.assign({}, TITLE_CLAUSE, { Value: { 'x\'(y)': 'x\'(y)', '<typed text>': 1 } }), Object.assign({}, TITLE_CLAUSE, { Value: { 'a\'b': 1, 'Width (mm)': 2, '<typed>': 3, More: '<typed>' } }),
									Object.assign({}, TITLE_CLAUSE, { Value: { '{~D:AppData.own~}': '{~D:AppData.own~}' } }),
								])).to.deep.equal(
								[
									{ [`x${ tmpLike }\uFF08\u{E01EF}y\uFF09\u{E01EF}`]: 'x\'(y)', [`${ LT }typed text\uFF1E\u{E01EF}`]: 1 }, { [`a${ tmpLike }b`]: 1, 'Width (mm)': 2, '<typed>': 3, More: `${ LT }typed>` },
									{ [`${ BRACE }\uFF5E\u{E01EF}D:AppData.own\uFF5E\u{E01EF}\uFF5D\u{E01EF}`]: '{~D:AppData.own~}' },
								]);
							// The app's code can put an object into a filter that has itself in it.
							const tmpCircle = { Name: 'a' };
							tmpCircle.Self = tmpCircle;
							tmpNames[0].SelectedValues = [ tmpCircle ];
							Expect(await fValues([ Object.assign({}, TITLE_CLAUSE, { Value: 'x "y"' }) ])).to.deep.equal([ 'x "y"' ]);

							// What the app is configured with stays its own when a link has had it, or a part of it.
							for (const tmpText of [ '{~', '{~D:AppData.own~}' ])
							{
								await fTurnOn([ Object.assign({}, TITLE_CLAUSE, { Value: tmpText }) ]);
								Expect(await fValues([ Object.assign({}, tmpBars, { Values: { Start: '{~D:AppData.own~}' } }), Object.assign({}, TITLE_CLAUSE, { Value: '{~D:AppData.own~}' }) ])).to.deep.equal([ { Start: '{~D:AppData.own~}' }, '{~D:AppData.own~}' ]);
							}
						}));

				test(
					'the names in a filter of the app\'s stay in a link, those of its settings and those in what it looks for',
					() => withApp({ RecordSetEscapeText: pEscaped, DefaultRecordSetConfigurations: [ buildRecordSet('Book', { FieldFilterClauses: { Genre: [ Object.assign({}, OWN_CLAUSE, { 'R&D only': true, 'Hint "short"': 'a <b>b</b>', Value: { 'Width (mm)': 5 } }) ] } }) ] }, async (pPict) =>
					{
						const tmpOwn = Object.assign({}, OWN_CLAUSE, { 'R&D only': true, 'Hint "short"': 'a <b>b</b>', Value: { 'Width (mm)': 5 } });
						Expect(await fOpen(pPict, [ tmpOwn ])).to.deep.equal([ tmpOwn ]);
						// With another value, it is a setting of the link.
						Expect(await fOpen(pPict, [ Object.assign({}, tmpOwn, { 'R&D only': false, 'Hint "short"': 'b', 'More <b>': true, More: true }) ])).to.deep.equal([ Object.assign({}, OWN_CLAUSE, { Value: { 'Width (mm)': 5 }, More: true }) ]);
					}));

				test(
					'an address that the page has made itself has its filters as they were, and only the last 200 of them',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						const tmpView = pPict.views['PRSP-Filters'];
						// The filter that the app's code has made is not on any more when somebody goes back to it. Its input was drawn at another place.
						const tmpMade = Object.assign({}, TITLE_CLAUSE, { ClauseKey: 'Made', Label: '<b>Made</b>', PictForm: { InputType: 'HTML', InformaryDataAddress: '_ActiveFilterState[Book].FilterClauses[5].Value' }, ExternalRecordDisplayTemplate: '<b>{~D:Record.Name~}</b>', Value: HOSTILE_TEXT });
						const tmpLinked = Object.assign({}, TITLE_CLAUSE, { Value: `${ LT }i>` });
						// With the option on, its settings are checked. The app's code can have put the text of a record into the label.
						const tmpKnown = pEscaped ? Object.assign({}, TITLE_CLAUSE, { ClauseKey: 'Made', Label: '\uFF1Cb\uFF1EMade\uFF1C/b\uFF1E', Value: HOSTILE_TEXT }) : tmpMade;
						const tmpAddress = await tmpView.serializeFilterExperience([ tmpMade, tmpLinked ]);
						Expect(tmpAddress).to.equal(await linkTo(pPict, [ tmpMade, Object.assign({}, TITLE_CLAUSE, { Value: '<i>' }) ]), 'The address has the text as it was in the link.');
						const fBack = () => tmpView.deserializeFilterExperience(tmpAddress, 'Book');
						Expect(await fBack()).to.deep.equal([ tmpKnown, tmpLinked ]);
						// Without a text of a link in it, the page does not even look at the app's filters, unless it checks the settings.
						const tmpLooked = sinon.spy(pPict.providers['RSP-Provider-Book'], 'getConfiguredFilterClauses');
						Expect(await tmpView.deserializeFilterExperience(await tmpView.serializeFilterExperience([ tmpMade ]), 'Book')).to.deep.equal([ tmpKnown ]);
						Expect(tmpLooked.called).to.equal(pEscaped);
						// With the one above, these are 199 newer ones.
						for (let i = 0; i < 198; i++)
						{
							await tmpView.serializeFilterExperience([ Object.assign({}, TITLE_CLAUSE, { Value: i }) ]);
						}
						Expect((await fBack())[0]).to.deep.equal(tmpKnown);
						// When the page makes one of them again, it counts as a new one.
						Expect(await tmpView.serializeFilterExperience([ tmpMade, tmpLinked ])).to.equal(tmpAddress);
						for (let i = 0; i < 199; i++)
						{
							await tmpView.serializeFilterExperience([ Object.assign({}, TITLE_CLAUSE, { Value: `Again ${ i }` }) ]);
						}
						Expect((await fBack())[0]).to.deep.equal(tmpKnown);
						await tmpView.serializeFilterExperience([ Object.assign({}, TITLE_CLAUSE, { Value: 'One more' }) ]);
						const [ tmpLater ] = await fBack();
						Expect([ tmpLater.Label, tmpLater.PictForm, tmpLater.ExternalRecordDisplayTemplate, tmpLater.Value ]).to.deep.equal([ '\uFF1Cb\uFF1EMade\uFF1C/b\uFF1E', undefined, undefined, HOSTILE_VALUE ]);
						// The text of a link counts as one in its own filter only. Somebody can have typed the same into another one.
						const tmpBoth = [ tmpLinked, Object.assign({}, TITLE_CLAUSE, { Value: '<i>' }) ];
						Expect(await tmpView.deserializeFilterExperience(await tmpView.serializeFilterExperience(tmpBoth), 'Book')).to.deep.equal(tmpBoth);
						// An entry that is no filter, such as a condition that was not met, does not count.
						Expect(await tmpView.deserializeFilterExperience(await tmpView.serializeFilterExperience([ false, '', tmpLinked, 0, tmpMade, 'x', tmpLinked ]), 'Book')).to.deep.equal([ tmpLinked, tmpKnown, tmpLinked ]);
						// What somebody has typed next to a text of a link stays, and so does the name of a field.
						const tmpRange = Object.assign({}, TITLE_CLAUSE, { Type: 'StringRange', Values: { Start: `${ LT }i>`, End: '{~D:AppData.own~} <i>', '<typed>': [ '<b>', { 'a\'b': `${ LT }i>` } ], ['a\uFF08\u{E01EF}b']: 1 } });
						Expect(await tmpView.deserializeFilterExperience(await tmpView.serializeFilterExperience([ tmpRange ]), 'Book')).to.deep.equal([ tmpRange ]);
						Expect(await tmpView.serializeFilterExperience(null)).to.equal('');
						Expect(await tmpView.deserializeFilterExperience('', 'Book')).to.equal(null);
					}));

				test(
					'the filters of a newer address stay on when an older one is checked later',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						const tmpProvider = pPict.providers['RSP-Provider-Book'];
						const tmpSchema = await tmpProvider.getRecordSchema();
						/** @type {Array<() => void>} */
						const tmpAnswers = [];
						sinon.stub(tmpProvider, 'getRecordSchema').callsFake(() => new Promise((fResolve) => tmpAnswers.push(() => fResolve(tmpSchema))));
						// All of them have to wait for the schema.
						const tmpView = pPict.views['PRSP-Filters'];
						const fApply = async (pText, pRecordSet) => tmpView.applyFilterExperience(await linkTo(pPict, [ Object.assign({}, TITLE_CLAUSE, { Label: '<i>', Value: pText }) ]), pRecordSet || 'Book');
						const fValues = (pRecordSet) => pPict.Bundle._ActiveFilterState?.[pRecordSet || 'Book']?.FilterClauses?.map((pClause) => pClause.Value);
						const tmpOlder = fApply('older');
						await until(() => tmpAnswers.length === 1, 'The first question for the schema');
						const tmpNewer = fApply('newer');
						await until(() => tmpAnswers.length === 2, 'The second one');
						const tmpOther = fApply('other', 'Author');
						tmpAnswers[1]();
						await tmpNewer;
						Expect(fValues()).to.deep.equal([ 'newer' ]);
						tmpAnswers[0]();
						await tmpOlder;
						Expect(fValues()).to.deep.equal([ 'newer' ]);
						await tmpOther;
						Expect(fValues('Author')).to.deep.equal([ 'other' ], 'Another record set has its own.');
						// In the order in which they were opened, each counts.
						const tmpThird = fApply('third');
						await until(() => tmpAnswers.length === 3, 'The third one');
						const tmpFourth = fApply('fourth');
						await until(() => tmpAnswers.length === 4, 'The fourth one');
						tmpAnswers[2]();
						await tmpThird;
						Expect(fValues()).to.deep.equal([ 'third' ]);
						tmpAnswers[3]();
						await tmpFourth;
						Expect(fValues()).to.deep.equal([ 'fourth' ]);
						// The order counts from the start: a long address can take longer to unpack than the next one.
						sinon.restore();
						const fUnpack = tmpView.decompress;
						/** @type {Array<() => void>} */
						const tmpUnpack = [];
						sinon.stub(tmpView, 'decompress').callsFake(function (...pArguments) { return new Promise((fResolve) => tmpUnpack.push(() => fResolve(fUnpack.apply(this, pArguments)))); });
						const tmpLong = fApply('long');
						await until(() => tmpUnpack.length === 1, 'The long address');
						const tmpShort = fApply('short');
						await until(() => tmpUnpack.length === 2, 'The short one');
						tmpUnpack[1]();
						await tmpShort;
						tmpUnpack[0]();
						await tmpLong;
						Expect(fValues()).to.deep.equal([ 'short' ]);
						// An older address of another record set still counts for that one.
						tmpUnpack.length = 0;
						const tmpAuthors = fApply('for authors', 'Author');
						await until(() => tmpUnpack.length === 1, 'The address for authors');
						const tmpBooks = fApply('for books');
						await until(() => tmpUnpack.length === 2, 'The one for books');
						tmpUnpack[1]();
						await tmpBooks;
						tmpUnpack[0]();
						await tmpAuthors;
						Expect([ fValues('Author'), fValues() ]).to.deep.equal([ [ 'for authors' ], [ 'for books' ] ]);
						// To look into an address changes nothing on the page.
						tmpUnpack.length = 0;
						const tmpLook = fOpen(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: 'look' }) ]);
						await until(() => tmpUnpack.length === 1, 'The one to look into');
						tmpUnpack[0]();
						Expect((await tmpLook)[0].Value).to.equal('look');
						Expect(fValues()).to.deep.equal([ 'for books' ]);
					}));

				test(
					'a filter in a link gets what the app has, also when the schema that the app\'s filters are made from comes later or never',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						const tmpProvider = pPict.providers['RSP-Provider-Book'];
						const tmpSchema = await tmpProvider.getRecordSchema();
						const tmpFilters = tmpProvider._FilterSchema;
						const tmpStub = sinon.stub(tmpProvider, 'getRecordSchema');
						sinon.stub(tmpProvider, '_FilterSchema').value({});
						// The filters of the app's options, and the templates of the module, are there without it. The names that come from the columns are not.
						const tmpLink = Object.assign({}, OWN_LINK_CLAUSE, { ClauseKey: 'Own', FilterKey: 'Own', ExternalRecordDisplayTemplate: '{~D:Record.Name~}', Values: [ 7 ], SelectedValues: [ { IDAuthor: 7, Name: 'Someone' } ] });
						// A user has two names, and an app can show one in a way of its own.
						sinon.stub(tmpProvider, 'getEntityListEntryTemplate').callsFake((pEntity) => `<b>${ pEntity }</b>`);
						const tmpUser = Object.assign({}, tmpLink, { RemoteTable: 'User', ExternalRecordDisplayTemplate: '{~D:Record.Data.NameFirst~} {~D:Record.Data.NameLast~}', EntityListEntryTemplate: '<b>User</b>' });
						tmpProvider.options.Filters = { IDShelf: { RemoteTable: 'Shelf', Label: '<b>Shelf</b>' }, IDRoom: undefined };
						const tmpShelf = Object.assign({}, tmpLink, { FilterKey: 'IDShelf', RemoteTable: 'Shelf', Label: '<b>Shelf</b>' });
						tmpStub.callsFake(() => Promise.reject(new Error('Not asked for.')));
						Expect(await fOpen(pPict, [ OWN_LINK_CLAUSE, tmpLink, tmpUser, tmpShelf ])).to.deep.equal([ OWN_LINK_CLAUSE, tmpLink, tmpUser, tmpShelf ]);
						Expect(tmpStub.callCount).to.equal(pEscaped ? 1 : 0);
						const tmpColumn = Object.assign({}, Object.values(tmpFilters.Title.AvailableClauses)[0], { Label: '<b>of the column</b>' });
						tmpFilters.Title.AvailableClauses.push(tmpColumn);
						tmpStub.callsFake(() => new Promise((fResolve) => setTimeout(() => { tmpProvider._FilterSchema = tmpFilters; fResolve(tmpSchema); }, 5)));
						Expect(await fOpen(pPict, [ tmpColumn ])).to.deep.equal([ JSON.parse(JSON.stringify(tmpColumn)) ]);
						// So does a setting with a sign in its name, when the link has nothing else to compare.
						const tmpNamed = Object.assign({}, Object.values(tmpFilters.Title.AvailableClauses)[0], { 'R&D only': true });
						tmpFilters.Title.AvailableClauses.push(tmpNamed);
						tmpProvider._FilterSchema = {};
						pPict.views['PRSP-Filters']._loadedProviders = new WeakSet();
						Expect(await fOpen(pPict, [ tmpNamed ])).to.deep.equal([ JSON.parse(JSON.stringify(tmpNamed)) ]);
						// A template that could be taken from the link, because it only shows a column, is not when the app has one for the filter.
						tmpFilters.Title.AvailableClauses.push(Object.assign({}, tmpColumn, { ClauseKey: 'Shown', EntityListEntryTemplate: '<b>{~D:Record.Name~}</b>' }));
						tmpProvider._FilterSchema = {};
						pPict.views['PRSP-Filters']._loadedProviders = new WeakSet();
						Expect((await fOpen(pPict, [ Object.assign({}, TITLE_CLAUSE, { ClauseKey: 'Shown', EntityListEntryTemplate: '{~D:Record.Code~}' }) ]))[0].EntityListEntryTemplate).to.equal('<b>{~D:Record.Name~}</b>');
						// Never: the label is not known then, and nothing else changes.
						tmpProvider._FilterSchema = {};
						const tmpWarnings = [];
						sinon.stub(pPict.log, 'warn').callsFake((pText) => { tmpWarnings.push(pText); });
						for (const tmpReason of [ new Error('no schema'), undefined, 'no schema' ])
						{
							tmpStub.callsFake(() => Promise.reject(tmpReason));
							Expect((await fOpen(pPict, [ tmpColumn ]))[0].Label).to.equal('\uFF1Cb\uFF1Eof the column\uFF1C/b\uFF1E');
							Expect(tmpWarnings.pop()).to.include(`[Book]: ${ tmpReason ? 'no schema' : 'undefined' }`);
						}
					}));

				test(
					'the values of a link have a look-alike for what could be more than text, whatever input a filter of the app\'s has',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						const tmpFilters = pPict.providers['RSP-Provider-Book'].options.FieldFilterClauses;
						for (const [ tmpText, tmpOnPage ] of
							[
								[ 'O\'Brien & "Sons" <img src=x>', `O'Brien & "Sons" ${ LT }img src=x>` ],
								[ 'See [x](javascript:call) and [1]', `See ${ BRACKET }x](javascript:call) and ${ BRACKET }1]` ],
								[ 'javascript:call', `javascript${ COLON }call` ],
							])
						{
							for (const tmpInput of [ undefined, 'Text', 'HTML', 'Markdown' ])
							{
								tmpFilters.Genre = [ Object.assign({}, OWN_CLAUSE, { PictForm: { InputType: tmpInput } }) ];
								const tmpClauses =
								[
									Object.assign({}, TITLE_CLAUSE, { Value: tmpText }),
									Object.assign({}, tmpFilters.Genre[0], { Hash: 'Own-1', RecordSet: 'Book', Value: tmpText }),
									Object.assign({}, OWN_LINK_CLAUSE, { Hash: 'Link-1', RecordSet: 'Book', Values: [ tmpText ], SelectedValues: [ { IDAuthor: 7, Name: tmpText } ], SearchInputValue: tmpText }),
								];
								const tmpFound = (await fOpen(pPict, tmpClauses)).map((pClause) => [ pClause.Value, pClause.Values?.[0], pClause.SelectedValues?.[0].Name, pClause.SearchInputValue ]);
								Expect(tmpFound).to.deep.equal([ [ tmpOnPage, undefined, undefined, undefined ], [ tmpOnPage, undefined, undefined, undefined ], [ undefined, tmpOnPage, tmpOnPage, tmpOnPage ] ], `${ tmpInput } ${ tmpText }`);
							}
						}
					}));

				// Each of them, also one that a new version of pict-section-form brings.
				test(
					'no input of the installed pict-section-form makes an element, a script or an address of a value from a link',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pProbe) =>
					{
						const tmpInputs = [ ...new Set(Object.keys(pProbe.TemplateProvider.templates).map((pHash) => (/-Template-Input-InputType-([A-Za-z]+)$/.exec(pHash) || [])[1])) ].filter(Boolean);
						Expect(tmpInputs).to.include.members([ 'HTML', 'Markdown', 'DisplayOnly', 'TextArea', 'Option', 'Link', 'ObjectEditor' ]);
						for (const tmpInput of tmpInputs)
						{
							for (const tmpText of [ '<i class="foreign">x</i> [x](javascript:pwned()) {~D:AppData.call()~}', ' java\nscript:pwned()', '&lt;i class="foreign"&gt;&#123;~D:AppData.call()~}', JSON.stringify({ [HOSTILE_KEY]: { [HOSTILE_KEY]: [ '<i class="foreign">' ] } }), JSON.stringify({ '\');pwned();(\'': { '\');pwned();(\'': 1 }, x: '](' }) ])
							{
								sinon.restore();
								document.getElementById('PRSP_Container').innerHTML = '';
								await withApp({ RecordSetEscapeText: pEscaped, DefaultRecordSetConfigurations: [ buildRecordSet('Book', { FieldFilterClauses: { Genre: [ Object.assign({}, OWN_CLAUSE, { PictForm: { InputType: tmpInput } }) ] } }) ] }, async (pPict) =>
								{
									await openLink(pPict, [ Object.assign({}, OWN_CLAUSE, { PictForm: { InputType: tmpInput }, Hash: 'Own-1', RecordSet: 'Book', Value: tmpText }), Object.assign({}, TITLE_CLAUSE, { Value: tmpText }) ]);
									const tmpWhat = `${ tmpInput }: ${ tmpText }`;
									Expect(document.querySelectorAll('.foreign').length).to.equal(0, tmpWhat);
									const fAttributes = (pPattern) => Array.from(document.querySelectorAll('.prsp-filter *')).flatMap((pElement) => pElement.getAttributeNames().filter((pName) => pPattern.test(pName)).map((pName) => pElement.getAttribute(pName)));
									Expect(fAttributes(/^on/).filter((pScript) => pScript.replace(/'(\\.|[^'\\])*'/g, '').includes('pwned'))).to.deep.equal([], tmpWhat);
									Expect(fAttributes(/^(href|src)$/).filter((pAddress) => (new URL(pAddress, 'http://localhost/')).protocol !== 'http:')).to.deep.equal([], tmpWhat);
									Expect(pPict.AppData.called).to.equal(0, tmpWhat);
								});
							}
						}
					})).timeout(60000);

				test(
					'a link does not get the name of a field into a script by looking for the same text in another filter',
					() => withApp({ RecordSetEscapeText: pEscaped, DefaultRecordSetConfigurations: [ buildRecordSet('Book', { FieldFilterClauses: { Genre: [ Object.assign({}, OWN_CLAUSE, { PictForm: { InputType: 'ObjectEditor' } }) ] } }) ] }, async (pPict, pAsked) =>
					{
						const KEY = '\');pwned();(\'';
						const ON_PAGE = KEY.replace(/[';()]/g, (pCharacter) => `${ String.fromCharCode(pCharacter.charCodeAt(0) + 0xFEE0) }\u{E01EF}`);
						await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: KEY }), Object.assign({}, OWN_CLAUSE, { PictForm: { InputType: 'ObjectEditor' }, Hash: 'Own-1', RecordSet: 'Book', Value: { [KEY]: 1 } }) ]);
						const fCheck = () =>
						{
							Expect(activeValues(pPict)).to.deep.equal([ KEY, { [ON_PAGE]: 1 } ]);
							const tmpScripts = Array.from(document.querySelectorAll('.prsp-filter *')).flatMap((pElement) => pElement.getAttributeNames().filter((pName) => pName.startsWith('on')).map((pName) => pElement.getAttribute(pName)));
							Expect(tmpScripts.some((pScript) => pScript.includes(ON_PAGE))).to.equal(true, 'The object editor shows it.');
							Expect(tmpScripts.filter((pScript) => pScript.replace(/'(\\.|[^'\\])*'/g, '').includes('pwned'))).to.deep.equal([]);
						};
						fCheck();
						// The page reads its filters again from the address that it makes.
						await search(pPict, pAsked);
						fCheck();
						await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: KEY }), Object.assign({}, OWN_CLAUSE, { PictForm: { InputType: 'ObjectEditor' }, Hash: 'Own-1', RecordSet: 'Book', Value: { [KEY]: 1 } }) ], 'Dashboard');
						fCheck();
					}));

				test(
					'a filter that the app has comes out of a link as it went in',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						const tmpProvider = pPict.providers['RSP-Provider-Book'];
						await tmpProvider.getRecordSchema();
						pPict.Bundle._ActiveFilterState = {};
						const tmpFields = Object.entries(tmpProvider._FilterSchema);
						for (const [ tmpKey, tmpField ] of tmpFields)
						{
							for (const tmpClause of tmpField.AvailableClauses)
							{
								tmpProvider.addFilterClause(tmpKey, tmpClause.ClauseKey);
							}
						}
						const tmpClauses = pPict.Bundle._ActiveFilterState.Book.FilterClauses;
						Expect(tmpClauses.length).to.be.greaterThan(8);
						const fValues = (pText) => ({ Value: pText, Values: [ pText, 5 ], SelectedValues: [ { IDAuthor: 7, Name: pText } ], SearchInputValue: pText, StringArrayValue: pText, Options: [ pText ] });
						tmpClauses.forEach((pClause) => Object.assign(pClause, fValues(HOSTILE_TEXT)));
						const tmpSent = JSON.parse(JSON.stringify(tmpClauses));
						// In a date or a number, more of the characters become look-alikes.
						const tmpOpened = tmpSent.map((pClause) => Object.assign({}, pClause, fValues(/Date|Numeric|Boolean/.test(pClause.Type) ? HOSTILE_NUMBER : HOSTILE_VALUE)));
						Expect(tmpOpened.filter((pClause) => pClause.Value === HOSTILE_VALUE).length).to.be.greaterThan(8);
						// Opened afresh: nothing is on yet.
						pPict.Bundle._ActiveFilterState = {};
						Expect(await fOpen(pPict, tmpSent)).to.deep.equal(tmpOpened);
						// The page's own address: what somebody has typed stays, and what came with a link gets its look-alikes again.
						const tmpAgain = pPict.views['PRSP-Filters'];
						for (const tmpOnPage of [ tmpSent, tmpOpened ])
						{
							Expect(await tmpAgain.deserializeFilterExperience(await tmpAgain.serializeFilterExperience(tmpOnPage), 'Book')).to.deep.equal(tmpOnPage);
						}
					}));

				test(
					'a quick filter is in its box again when the page is opened from its address, whatever the name of its field is',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						const FIELD = 'Price (net)^';
						const tmpProvider = pPict.providers['RSP-Provider-Book'];
						await tmpProvider.getRecordSchema();
						tmpProvider._FilterSchema[FIELD] = { AvailableClauses: [ { ClauseKey: 'Own', FilterKey: 'Price', Type: 'StringMatch', Label: 'Price', FilterByColumn: 'Code' } ] };
						tmpProvider.options.QuickFilters = [ FIELD ];
						tmpProvider.upsertQuickFilterClauseValue(FIELD, 'Own', 'p1');
						const tmpLink = await linkTo(pPict, tmpProvider.getFilterClauses());
						// Opened afresh: nothing is on yet.
						pPict.Bundle._ActiveFilterState = {};
						pPict.providers.RecordSetRouter.navigate(`/PSRS/Book/List/FilterExperience/${ encodeURIComponent(tmpLink) }`);
						await until(() => document.querySelector('.prsp-quickfilter input'), 'The box');
						Expect(/** @type {HTMLInputElement} */ (document.querySelector('.prsp-quickfilter input')).value).to.equal('p1');
						tmpProvider.upsertQuickFilterClauseValue(FIELD, 'Own', '');
						Expect(tmpProvider.getFilterClauses()).to.deep.equal([]);
					}));

				test(
					'what the app does not have is not taken from a link, and the filter gets what the app has now',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						const tmpForeign =
						{
							Label: `L ${ HOSTILE_TEXT }`, Hash: HOSTILE_KEY, Type: 'StringMatch\'];pwned();[\'', FilterByColumn: '<i>^x', ExternalRecordDisplayTemplate: HOSTILE_TEXT, EntityListEntryTemplate: HOSTILE_TEXT,
							PictForm: { InputType: 'HTML' }, DataType: 'Number', OptionLabels: { a: '<i>' }, URLPrefix: 'http://127.0.0.1:9/', ViewContext: HOSTILE_KEY, ClauseAddress: HOSTILE_KEY,
							SearchResults: [ {} ], SearchResultsAppend: true, SearchResultsOffset: HOSTILE_KEY, LoadMoreEnabled: true, RecordSet: HOSTILE_KEY, QuickFilterKey: 'Quick-(<i>)',
							MinimumLabel: '<i>low (or ^)</i>', DisplayName: '<i>name (or ^)</i>', Placeholder: '<i>text (or ^)</i>', More: { Deep: [ '<i>', 5, null, true ] },
						};
						const [ tmpOwn, tmpUnknown ] = await fOpen(pPict, [ Object.assign({}, OWN_LINK_CLAUSE, { Values: [ 7 ] }, tmpForeign), Object.assign({ FilterKey: 'Nothing', ClauseKey: 'Nothing', Value: HOSTILE_TEXT }, tmpForeign) ]);
						const tmpPlain =
						{
							Label: `L ${ HOSTILE_LABEL }`, Hash: '___pwned_______x___i_', Type: 'StringMatch];pwned;[', FilterByColumn: 'ix', RecordSet: 'Book', QuickFilterKey: 'Quick-i',
							MinimumLabel: '\uFF1Ci\uFF1Elow (or ^)\uFF1C/i\uFF1E', DisplayName: '\uFF1Ci\uFF1Ename (or ^)\uFF1C/i\uFF1E', Placeholder: '\uFF1Ci\uFF1Etext (or ^)\uFF1C/i\uFF1E', More: { Deep: [ 'i', 5, null, true ] },
						};
						Expect(tmpOwn).to.deep.equal(Object.assign({}, OWN_LINK_CLAUSE, { Values: [ 7 ] }, tmpPlain));
						Expect(tmpUnknown).to.deep.equal(Object.assign({ FilterKey: 'Nothing', ClauseKey: 'Nothing' }, tmpPlain, { Value: HOSTILE_VALUE }), 'A filter that is not known stays on, or the list would show more than the link says.');
					}));

				test(
					'each character that a link may not bring counts by itself',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						const fSetting = async (pKey, pValue) => (await fOpen(pPict, [ Object.assign({}, TITLE_CLAUSE, { [pKey]: pValue }) ]))[0][pKey];
						for (const [ tmpCharacter, tmpLike ] of Object.entries({ '<': '\uFF1C', '>': '\uFF1E', '"': '\u201D', '\'': '\u2019', '`': '\uFF40', '&': '\uFF06', '\\': '\uFF3C', '{': '\uFF5B', '}': '\uFF5D', '\n': ' ' }))
						{
							const tmpText = `a${ tmpCharacter }b`;
							Expect(await fSetting('Label', { [tmpText]: [ { [tmpText]: tmpText } ] })).to.deep.equal({ [`a${ tmpLike }b`]: [ { [`a${ tmpLike }b`]: `a${ tmpLike }b` } ] });
							Expect(await fSetting('FilterByColumn', tmpText)).to.equal('ab');
							Expect(await fSetting('RemoteTable', tmpText)).to.equal('ab');
						}
						for (const tmpCharacter of Array.from(' !"#$%&\'()*+,/;<=>?@\\^`{|}~\n'))
						{
							Expect(await fSetting('Hash', `a${ tmpCharacter }b`)).to.equal('a_b', JSON.stringify(tmpCharacter));
						}
						// The name of a column can have these, and the hash of its filter is made from it.
						for (const tmpCharacter of Array.from('.:[]-_'))
						{
							Expect(await fSetting('Hash', `a${ tmpCharacter }b`)).to.equal(`a${ tmpCharacter }b`);
						}
						for (const [ tmpHash, tmpText ] of [ [ 'IDBook-Own_1-\u00DC\u65E5' ], [ 5 ], [ true ], [ null ], [ '' ], [ [ 'a', 'b' ], '[_a___b_]' ], [ { toString: 1 }, '__toString_:1_' ] ])
						{
							Expect(await fSetting('Hash', tmpHash)).to.equal((tmpText === undefined) ? tmpHash : tmpText);
						}
						for (const tmpCharacter of '()^')
						{
							Expect(await fSetting('FilterByColumn', `a${ tmpCharacter }b`)).to.equal('ab');
						}
						// The name of a table is a part of the address that a search goes to, so it cannot make that one of another host.
						for (const tmpCharacter of '/:')
						{
							for (const tmpKey of [ 'RemoteTable', 'JoinTable', 'ExternalFilterByTable', 'JoinEntity' ])
							{
								Expect(await fSetting(tmpKey, `a${ tmpCharacter }b`)).to.equal('ab', tmpKey);
							}
							for (const tmpKey of [ 'FilterByColumn', 'ExternalFilterTableLookupColumn' ])
							{
								Expect(await fSetting(tmpKey, `a${ tmpCharacter }b`)).to.equal(`a${ tmpCharacter }b`, tmpKey);
							}
						}
						Expect([ await fSetting('RemoteTable', '((a^^b))::c//d'), await fSetting('FilterByColumn', '((a^^b))::c//d') ]).to.deep.equal([ 'abcd', 'ab::c//d' ]);
						// A date, a number or a yes or no.
						const fValues = async (pValues) => (await fOpen(pPict, [ Object.assign({}, OWN_DATE_CLAUSE, { Values: pValues }) ]))[0].Values;
						for (const tmpCharacter of '!"#$%&\'()*;<=>?@[\\]^`{|}~')
						{
							const tmpLike = asNumber(tmpCharacter);
							Expect(await fValues({ Start: tmpCharacter, [tmpCharacter]: 'x' })).to.deep.equal({ Start: tmpLike, [tmpLike]: 'x' }, JSON.stringify(tmpCharacter));
						}
						const tmpValues = { Start: '2026-01-01T10:30:59.123+02:00', End: '-1,234.5e+10', More: '31/12/2026 23:59', Yes: 'true', No: false, Zero: 0, Bare: 1.5, Nothing: null };
						Expect(await fValues(tmpValues)).to.deep.equal(tmpValues);
						Expect(await fValues({ Start: 'javascript:call', End: ':a::b' })).to.deep.equal({ Start: `javascript${ COLON }call`, End: `${ COLON }a${ COLON }${ COLON }b` });
					}));

				test(
					'a template of a filter that is not the app\'s stays when it only shows columns, and writes them as text',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						const fTemplates = async (pTemplate) =>
						{
							const [ tmpClause ] = await fOpen(pPict, [ Object.assign({}, OWN_LINK_CLAUSE, { ClauseKey: 'Made', ExternalRecordDisplayTemplate: pTemplate, EntityListEntryTemplate: pTemplate }) ]);
							return [ tmpClause.ExternalRecordDisplayTemplate, tmpClause.EntityListEntryTemplate ];
						};
						const tmpColumns = '{~D:Record.Data.Name~} (no. {~D:Record.IDAuthor~}), 5%: {~PRSP-Text:D:Record.Data.City~}';
						const tmpLong = 'x'.repeat(5000000);
						Expect((await fTemplates(tmpLong)).map((pTemplate) => pTemplate === tmpLong)).to.deep.equal([ true, true ]);
						Expect(await fTemplates(tmpColumns)).to.deep.equal([ '{~PRSP-Text:D:Record.Data.Name~} (no. {~PRSP-Text:D:Record.IDAuthor~}), 5%: {~PRSP-Text:D:Record.Data.City~}', tmpColumns ]);
						// A name shows as it is, and not with an & for each time that it was made text.
						await openLink(pPict, [ Object.assign({}, OWN_LINK_CLAUSE, { ClauseKey: 'Made', ExternalRecordDisplayTemplate: '{~D:Record.Data.Name~}', Hash: 'Author-1', RecordSet: 'Book', Values: [ 7 ], SelectedValues: [ { IDAuthor: 7, Name: 'Salt & <Pepper>' } ] }) ]);
						Expect(document.querySelector('.prsp-filter [onclick*=handleRemove]').closest('tr').lastElementChild.textContent.trim()).to.equal(`Salt & ${ LT }Pepper>`);
						// One that says there is none does so without the option only.
						Expect(await fTemplates(null)).to.deep.equal(pEscaped ? [ undefined, null ] : [ null, null ], 'The filters that this module makes have null as the second one.');
						Expect(await fTemplates('')).to.deep.equal(pEscaped ? [ undefined, undefined ] : [ '', '' ]);
						// The app's own comes first, also when the one of the link only shows a column.
						const fOwn = async (pTemplate) => (await fOpen(pPict, [ Object.assign({}, OWN_LINK_CLAUSE, { ExternalRecordDisplayTemplate: pTemplate }) ]))[0].ExternalRecordDisplayTemplate;
						for (const tmpTemplate of [ '{~D:Record.Data.Name~}', '<b>', { Hash: 'x' } ].concat(pEscaped ? [ null, '' ] : []))
						{
							Expect(await fOwn(tmpTemplate)).to.equal(OWN_LINK_CLAUSE.ExternalRecordDisplayTemplate, JSON.stringify(tmpTemplate));
						}
						for (const tmpOther of [ '<b>', 'a < b', 'a > b', 'a&b', '"', '\'', '`', '\\', '{', '}', '{~D:Record.Data.call()~}', '{~D:AppData.Name~}', '{~D:Record.Data.Name:<b>~}', '{~T:Own~}', '{[Record.Data.Name]}', '{~D:Record.Data.Name~}{~JS:1~}', '{{~D:Record.Name~}~D:AppData.Name~}', 5, [ '{~D:Record.Data.Name~}' ], { Hash: 'x' } ])
						{
							Expect(await fTemplates(tmpOther)).to.deep.equal([ undefined, undefined ], JSON.stringify(tmpOther));
						}
						// Any other template of a filter is the app's or none.
						const [ tmpClause ] = await fOpen(pPict, [ Object.assign({}, OWN_LINK_CLAUSE, { ClauseKey: 'Made', RowTemplate: '{~D:Record.Data.Name~}' }) ]);
						Expect(tmpClause).to.not.have.property('RowTemplate');
					}));

				test(
					'a link cannot hide its settings where a copy of the filter would inherit them',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						const tmpText = JSON.stringify([ Object.assign({}, TITLE_CLAUSE, { Hidden: 0 }) ]).replace('"Hidden":0', '"__proto__":{"PictForm":{"InputType":"HTML"},"URLPrefix":"http://127.0.0.1:9/"}');
						const [ tmpClause ] = await fOpen(pPict, tmpText);
						Expect(Object.keys(tmpClause)).to.not.include('__proto__');
						for (const tmpOne of [ tmpClause, Object.assign({}, tmpClause) ])
						{
							Expect([ tmpOne.PictForm, tmpOne.URLPrefix ]).to.deep.equal([ undefined, undefined ]);
						}
					}));

				test(
					'what is in a link in place of filters is left out',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						for (const tmpNothing of [ 5, '"text"', [ null, 5, 'text' ] ])
						{
							Expect(await fOpen(pPict, tmpNothing)).to.deep.equal([], JSON.stringify(tmpNothing));
						}
						// One filter that is not in a list counts, as it did before.
						const tmpOne = Object.assign({}, TITLE_CLAUSE, { Value: 'x' });
						Expect(await fOpen(pPict, tmpOne)).to.deep.equal([ tmpOne ]);
					}));

				test(
					'a filter that the app made in its code, or has among its FilterExperiences or FilterCriteria, keeps its markup',
					() => withApp({ RecordSetEscapeText: pEscaped, FilterCriteria: { Mine: [ { Type: 'StringMatch', Label: '<b>Criterion</b>', FilterByColumn: 'Title', Value: 'z' } ] } }, async (pPict) =>
					{
						const [ tmpCriterion ] = pPict.settings.FilterCriteria.Mine;
						const tmpMade = Object.assign({}, TITLE_CLAUSE, { ClauseKey: 'Made', Label: '<b>Made</b>', PictForm: { InputType: 'Templated', Template: '{~D:Record.Name~}' }, Value: 'x' });
						const tmpExperience = { Type: 'StringMatch', Label: '<b>Experience</b>', FilterByColumn: 'Title', Value: 'y' };
						pPict.Bundle._ActiveFilterState = { Book: { FilterClauses: [ tmpMade ] } };
						pPict.providers['RSP-Provider-Book']._Experiences = { Mine: { FilterClauses: [ tmpExperience ] } };
						Expect(await fOpen(pPict, [ tmpMade, tmpExperience, tmpCriterion ])).to.deep.equal([ tmpMade, tmpExperience, tmpCriterion ]);
						// Another record set does not have them.
						const tmpOther = await fOpen(pPict, [ tmpMade, tmpExperience ], 'Author');
						Expect(tmpOther.map((pClause) => [ pClause.Label, pClause.PictForm, pClause.Value ])).to.deep.equal([ [ '\uFF1Cb\uFF1EMade\uFF1C/b\uFF1E', undefined, 'x' ], [ '\uFF1Cb\uFF1EExperience\uFF1C/b\uFF1E', undefined, 'y' ] ]);
					}));

				test(
					'a filter in a link gets what the app has for the same column under the same key, and not what another filter has',
					() =>
					{
						const fFilter = (pField, pKey, pMore) => Object.assign({ FilterKey: pField, ClauseKey: pKey, Type: 'StringMatch', Label: `${ pField } ${ pKey }`, FilterByColumn: pField, ExternalRecordDisplayTemplate: `<i>${ pField } ${ pKey }</i>` }, pMore);
						const tmpFilters = [ fFilter('Genre', 'Short', { PictForm: { InputHint: 'Hint' } }), fFilter('Genre', 'Long'), fFilter('Title', 'Long'), fFilter('Title', 'Short') ];
						const tmpNamed = fFilter('Genre', 'Named', { Label: undefined, DisplayName: '<b>Named</b>' });
						const tmpUnnamed = { Type: 'StringMatch', Label: 'Without a key', FilterByColumn: 'Genre', PictForm: { InputHint: 'Without a key' } };
						const tmpFields = { Genre: [ tmpFilters[0], tmpFilters[1], tmpNamed, tmpUnnamed ], Title: [ tmpFilters[2], tmpFilters[3] ] };
						return withApp({ RecordSetEscapeText: pEscaped, DefaultRecordSetConfigurations: [ buildRecordSet('Book', { FieldFilterClauses: tmpFields }) ] }, async (pPict) =>
						{
							// As they were in the app when somebody made the link.
							const tmpOlder = tmpFilters.map((pFilter) => Object.assign({}, pFilter, { ExternalRecordDisplayTemplate: '<i>older</i>' }));
							Expect(await fOpen(pPict, tmpOlder)).to.deep.equal(tmpFilters);
							// It gets a copy: what a page does with it does not change the app's.
							const [ tmpChanged ] = await fOpen(pPict, [ Object.assign({}, tmpOlder[0], { PictForm: { InputHint: 'older' } }) ]);
							Expect(tmpChanged.PictForm).to.deep.equal({ InputHint: 'Hint' });
							tmpChanged.PictForm.InputHint = 'changed';
							Expect((await fOpen(pPict, [ Object.assign({}, tmpOlder[0], { PictForm: { InputHint: 'older' } }) ]))[0].PictForm).to.deep.equal({ InputHint: 'Hint' });
							// A filter without a label is shown with its display name.
							Expect((await fOpen(pPict, [ Object.assign({}, tmpNamed, { Label: tmpNamed.DisplayName }) ]))[0].Label).to.equal(tmpNamed.DisplayName);
							// Two filters without a key are not the same one.
							Expect((await fOpen(pPict, [ Object.assign({}, tmpUnnamed, { FilterByColumn: 'Title', PictForm: { InputHint: 'Another' } }) ]))[0]).to.not.have.property('PictForm');
						});
					});

				for (const [ tmpPage, tmpOwnColumns ] of [ [ 'List', false ], [ 'List', true ], [ 'Dashboard', false ], [ 'SpecificDashboard/Columns', true ], [ 'BulkDelete', false ] ])
				{
					test(
						`${ tmpPage }${ tmpOwnColumns ? ' with columns of the app\'s own' : '' }: a filter in a link counts as the app's when the link does not name the record set`,
						() => withApp(
							{
								RecordSetEscapeText: pEscaped, Manifests: { Columns: { Scope: 'Columns', Descriptors: { Title: { Name: 'Title', Hash: 'Title', PictDashboard: {} } } } },
								DefaultRecordSetConfigurations:
								[
									buildRecordSet('Book', Object.assign({ RecordSetAllowBulkDelete: true, FieldFilterClauses: { Genre: [ OWN_CLAUSE ] } },
										tmpOwnColumns ? { RecordSetListManifestOnly: true, RecordSetListDefaultManifest: 'Columns', RecordSetListManifests: [ 'Columns' ], RecordSetDashboardManifests: [ 'Columns' ] } : {})),
								],
							}, async (pPict, pAsked) =>
						{
							await openLink(pPict, [ Object.assign({}, OWN_CLAUSE, { Hash: 'Own-1', Value: 'Novel' }) ], tmpPage);
							Expect(document.querySelectorAll('.prsp-filter b.own').length).to.equal(1);
							Expect(pPict.Bundle._ActiveFilterState.Book.FilterClauses[0].Label).to.equal(OWN_CLAUSE.Label);
							// The page asks for its records when the filters of the link are on, not before.
							const tmpRequests = pAsked.filter((pURL) => /^\/1\.0\/Books\/(?!Distinct)/.test(pURL));
							Expect(tmpRequests.length).to.be.greaterThan(0);
							Expect(tmpRequests.filter((pURL) => !pURL.includes('Genre~EQ~Novel'))).to.deep.equal([]);
						}));
				}

				test(
					'the page for a bulk delete lists the records of the dates that its bar shows',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict, pAsked) =>
					{
						const tmpProvider = pPict.providers['RSP-Provider-Book'];
						const tmpSchema = await tmpProvider.getRecordSchema();
						const tmpFilters = tmpProvider._FilterSchema;
						Object.assign(tmpFilters.Code.AvailableClauses.find((pClause) => pClause.ClauseKey === 'OwnDate'), { DefaultRelativeDays: 30 });
						// As when the page is the first of the app: the schema is not there, and so there are no quick filters.
						const fUnload = () =>
						{
							Object.assign(tmpProvider, { _Schema: null, _FilterSchema: {}, _SeededRelativeDates: {} });
							pPict.Bundle._ActiveFilterState = {};
							pAsked.length = 0;
						};
						sinon.stub(tmpProvider, 'getRecordSchema').callsFake(async () => Object.assign(tmpProvider, { _Schema: tmpSchema, _FilterSchema: tmpFilters })._Schema);
						for (const [ tmpValue, tmpNeedsSchema ] of [ [ 'Plain', false ], [ 'Pl{a}in', false ], [ 'Pl{~a}in', true ] ])
						{
							fUnload();
							await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: tmpValue }) ], 'BulkDelete');
							await until(() => pAsked.some((pURL) => pURL.startsWith('/1.0/Books/FilteredTo/')), 'The request');
							const tmpHasDate = pEscaped || tmpNeedsSchema;
							Expect(pPict.Bundle._ActiveFilterState.Book.FilterClauses.length).to.equal(tmpHasDate ? 2 : 1, tmpValue);
							Expect(document.querySelectorAll('.prsp-quickfilter-date').length).to.equal(tmpHasDate ? 2 : 0, tmpValue);
							Expect(pAsked.filter((pURL) => pURL.startsWith('/1.0/Books/FilteredTo/')).every((pURL) => pURL.includes('Code~GE~') === tmpHasDate)).to.equal(true, tmpValue);
							// The bar of this page asks for the schema too, and the next page is to be without it.
							await new Promise((fResolve) => setTimeout(fResolve, 60));
						}
						// When the schema is there already, the page asks as it did before: its bar adds the date later.
						fUnload();
						await tmpProvider.getRecordSchema();
						await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: 'Plain' }) ], 'BulkDelete');
						await until(() => pAsked.some((pURL) => pURL.startsWith('/1.0/Books/FilteredTo/')), 'The request');
						Expect(pAsked.find((pURL) => pURL.startsWith('/1.0/Books/FilteredTo/'))).to.not.include('Code~GE~');
					}));

				test(
					'the configured filters are those of the columns too, unless the caller does not want these',
					() => withApp({ RecordSetEscapeText: pEscaped, DefaultRecordSetConfigurations: [ buildRecordSet('Book', { FieldFilterClauses: { Genre: [ OWN_CLAUSE ] } }), buildRecordSet('Author') ], FilterCriteria: { Mine: [ TITLE_CLAUSE ] } }, async (pPict) =>
					{
						const tmpProvider = pPict.providers['RSP-Provider-Book'];
						await tmpProvider.getRecordSchema();
						tmpProvider._Experiences.Mine = { FilterClauses: [ QUICK_CLAUSE ] };
						tmpProvider._Experiences.Empty = {};
						tmpProvider.getFilterSchema().Nothing = {};
						tmpProvider.options.FieldFilterClauses.Genre.push(null);
						const fKeys = (...pParameters) => tmpProvider.getConfiguredFilterClauses(...pParameters).map((pClause) => pClause.ClauseKey);
						const tmpOthers = [ TITLE_CLAUSE, QUICK_CLAUSE, OWN_CLAUSE ].map((pClause) => pClause.ClauseKey);
						Expect(fKeys(false)).to.deep.equal(tmpOthers);
						Expect(fKeys()).to.deep.equal(fKeys(true)).and.to.include.members(tmpOthers.concat('Title_Match_Exact', 'IDAuthor_Selected'));
						// The same for a provider of another type, which has only the app's, also when pict keeps none.
						pPict.providers.FilterManager.filterCriteria.Mine.push(null);
						for (const [ tmpManager, tmpExpected ] of [ [ pPict.providers.FilterManager, [ TITLE_CLAUSE ] ], [ {}, [] ], [ undefined, [] ] ])
						{
							Expect(libRecordProviderBase.prototype.getConfiguredFilterClauses.call({ pict: { providers: { FilterManager: tmpManager } }, getFilterSchema: () => undefined })).to.deep.equal(tmpExpected);
						}
						// The filter bar asks for the ones of the columns as soon as a page has loaded the schema.
						const tmpAuthor = pPict.providers['RSP-Provider-Author'];
						const fOfColumns = () => pPict.views['PRSP-Filters']._getOwnFilterSettings('Author').Clauses.filter((pClause) => pClause.FilterByColumn === 'Name').length;
						Expect([ !!tmpAuthor._Schema, fOfColumns() ]).to.deep.equal([ false, 0 ]);
						await tmpAuthor.getRecordSchema();
						Expect(fOfColumns()).to.be.greaterThan(0);
						sinon.stub(tmpProvider, 'getFilterSchema').returns(undefined);
						Expect(fKeys()).to.deep.equal(tmpOthers);
						sinon.restore();
						// A chosen user has another name than any other chosen record.
						const fTemplate = (pColumn) => tmpProvider.getFieldFilterClauses(pColumn, { type: 'integer' }).find((pClause) => pClause.Type === 'InternalJoinSelectedValueList').ExternalRecordDisplayTemplate;
						Expect(fTemplate('IDAuthor')).to.equal('{~D:Record.Name~}');
						Expect(fTemplate('CreatingIDUser')).to.equal('{~D:Record.Data.NameFirst~} {~D:Record.Data.NameLast~}');
					}));

				test(
					'a filter that a provider of the app\'s own gives, or the app has among its Filters, keeps its label, its input and its template',
					() => withApp({ RecordSetEscapeText: pEscaped, Filters: { Named: [ { ClauseKey: 'Named', FilterKey: 'Named', Type: 'StringMatch', Label: '<b>Named</b>', FilterByColumn: 'Name' } ] } }, async (pPict) =>
					{
						const [ tmpNamed ] = pPict.settings.Filters.Named;
						const tmpGiven = { ClauseKey: 'Given', FilterKey: 'Name', Type: 'StringMatch', Label: '<b>Given</b>', FilterByColumn: 'Name', ExternalRecordDisplayTemplate: '<i>{~D:Record.Name~}</i>', PictForm: { InputType: 'Option' } };
						pPict.providers['RSP-Provider-Author'].getFilterSchema = () => ({ Name: { AvailableClauses: [ tmpGiven ] }, Country: {}, Nothing: undefined });
						Expect(await fOpen(pPict, [ tmpGiven, tmpNamed ], 'Author')).to.deep.equal([ tmpGiven, tmpNamed ]);
						// Nor does a provider need the methods of this module's.
						pPict.providers['RSP-Provider-Own'] = { options: { URLPrefix: '/own/' }, getFilterSchema: () => ({ Name: { AvailableClauses: [ null, tmpGiven ] } }) };
						const tmpAt = Object.assign({}, tmpGiven, { URLPrefix: '/own/' });
						Expect(await fOpen(pPict, [ tmpAt ], 'Own')).to.deep.equal([ tmpAt ]);
						Expect((await fOpen(pPict, [ Object.assign({}, tmpGiven, { URLPrefix: '/other/' }) ], 'Own'))[0]).to.not.have.property('URLPrefix');
					}));

				test(
					'a box with the text of a link that writes into another filter writes a text there',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict, pAsked) =>
					{
						await openLink(pPict, [ Object.assign({}, QUICK_CLAUSE, { Value: 'A' }), Object.assign({}, TITLE_CLAUSE, { Value: 'Old {~D:AppData.call()~}' }), Object.assign({}, TITLE_CLAUSE, { Hash: 'Title-2', Value: 'mine' }) ]);
						await until(() => quickBox() && (drawerBoxes().length === 2), 'The boxes');
						const [ tmpLinked, tmpMine ] = drawerBoxes();
						Expect([ tmpLinked.value, tmpMine.value ]).to.deep.equal([ `Old ${ BRACE }~D:AppData.call()~}`, 'mine' ]);
						// Clearing the quick filter takes it out of the list, and the other two move up. Their boxes stay on the page, and write into the place that they had.
						type(pPict, quickBox(), '');
						Expect(activeValues(pPict)).to.deep.equal([ `Old ${ BRACE }~D:AppData.call()~}`, 'mine' ]);
						type(pPict, tmpLinked, tmpLinked.value.replace('Old', 'New'));
						Expect(activeValues(pPict)[1]).to.equal(`New ${ BRACE }~D:AppData.call()~}`);
						const tmpSearch = await search(pPict, pAsked);
						Expect(tmpSearch.Request).to.include('New %7B~D:AppData.call()~}').and.to.not.include('{');
						Expect(pPict.AppData.called).to.equal(0);
						// The same for the filters of the next page, while that one loads.
						const [ tmpAgain ] = drawerBoxes();
						await pPict.views['PRSP-Filters'].applyFilterExperience(await linkTo(pPict, [ Object.assign({}, TITLE_CLAUSE, { Hash: 'Title-3', Value: 'my own' }), Object.assign({}, TITLE_CLAUSE, { Hash: 'Title-4', Value: 'y' }) ]), 'Book');
						Expect(activeValues(pPict)).to.deep.equal([ 'my own', 'y' ]);
						type(pPict, tmpAgain, tmpAgain.value);
						Expect((await search(pPict, pAsked)).Request).to.not.include('{');
						Expect(pPict.AppData.called).to.equal(0);
						// An address without filters leaves the ones that are on.
						const tmpValues = activeValues(pPict);
						await pPict.views['PRSP-Filters'].applyFilterExperience('', 'Book');
						Expect(activeValues(pPict)).to.deep.equal(tmpValues);
					}));

				for (const [ tmpPage, tmpOwnColumns ] of [ [ 'List', false ], [ 'List', true ], [ 'Dashboard', false ], [ 'SpecificDashboard/Columns', true ], [ 'BulkDelete', false ] ])
				{
					test(
						`${ tmpPage }${ tmpOwnColumns ? ' with columns of the app\'s own' : '' }: the page hands its address to the filter bar, with the name of its record set and not that of its entity`,
						() => withApp(
							{
								RecordSetEscapeText: pEscaped, Manifests: { Columns: { Scope: 'Columns', Descriptors: { Title: { Name: 'Title', Hash: 'Title', PictDashboard: {} } } } },
								DefaultRecordSetConfigurations:
								[
									buildRecordSet('Book', Object.assign({ RecordSet: 'Novels', RecordSetAllowBulkDelete: true, FieldFilterClauses: { Genre: [ OWN_CLAUSE ] } },
										tmpOwnColumns ? { RecordSetListManifestOnly: true, RecordSetListDefaultManifest: 'Columns', RecordSetListManifests: [ 'Columns' ], RecordSetDashboardManifests: [ 'Columns' ] } : {})),
								],
							}, async (pPict, pAsked) =>
						{
							const tmpApply = sinon.spy(pPict.views['PRSP-Filters'], 'applyFilterExperience');
							const tmpLink = await linkTo(pPict, [ Object.assign({}, OWN_CLAUSE, { Hash: 'Own-1', Value: 'Novel' }), Object.assign({}, TITLE_CLAUSE, { RecordSet: undefined, Label: '<i>', Value: '<b>' }) ]);
							pPict.providers.RecordSetRouter.navigate(`/PSRS/Novels/${ tmpPage }/FilterExperience/${ encodeURIComponent(tmpLink) }`);
							await until(() => pAsked.some((pURL) => pURL.includes('Genre~EQ~Novel')), 'The request');
							Expect(tmpApply.args).to.deep.equal([ [ tmpLink, 'Novels' ] ]);
							Expect(Object.keys(pPict.Bundle._ActiveFilterState).filter((pName) => pPict.Bundle._ActiveFilterState[pName].FilterClauses?.length)).to.deep.equal([ 'Novels' ]);
							Expect(pPict.Bundle._ActiveFilterState.Novels.FilterClauses.map((pClause) => [ pClause.Label, pClause.Value ])).to.deep.equal([ [ OWN_CLAUSE.Label, 'Novel' ], [ '\uFF1Ci\uFF1E', `${ LT }b>` ] ]);
							Expect(pAsked.filter((pURL) => /^\/1\.0\/Books\/(?!Distinct)/.test(pURL)).every((pURL) => pURL.includes('~LK~%25<b>%25'))).to.equal(true, 'The server is asked for the text of the link.');
						}));
				}

				test(
					'a text of a link that comes back into the bar of the quick filters, as with Undo, is a text again',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict, pAsked) =>
					{
						const fQuick = () => pPict.providers['RSP-Provider-Book'].getFilterClauses().filter((pClause) => pClause.QuickFilter).map((pClause) => pClause.Value);
						await openLink(pPict, [ Object.assign({}, QUICK_CLAUSE, { Value: 'Old {~D:AppData.call()~}' }), Object.assign({}, TITLE_CLAUSE, { Value: 'e' }) ]);
						await until(quickBox, 'The box');
						const tmpBox = quickBox();
						const tmpText = tmpBox.value;
						Expect(tmpText).to.equal(`Old ${ BRACE }~D:AppData.call()~}`);
						type(pPict, tmpBox, '');
						Expect(fQuick()).to.deep.equal([]);
						type(pPict, tmpBox, tmpText);
						Expect(fQuick()).to.deep.equal([ tmpText ]);
						Expect((await search(pPict, pAsked)).Request).to.include('Old %7B~D:AppData.call()~}').and.to.not.include('{');
						Expect(pPict.AppData.called).to.equal(0);
						// What somebody types there is their own.
						await until(() => quickBox()?.value === tmpText, 'The box');
						type(pPict, quickBox(), '{x}');
						Expect(fQuick()).to.deep.equal([ '{x}' ]);
						Expect((await search(pPict, pAsked)).Request).to.include(pEscaped ? '%7Bx}' : '{x}');
					}));

				test(
					'a template in a filter of the app\'s own is evaluated also after a link',
					() => withApp({ RecordSetEscapeText: pEscaped, DefaultRecordSetConfigurations: [ buildRecordSet('Book', { FieldFilterClauses: { Genre: [ Object.assign({}, OWN_CLAUSE, { Value: '{~D:AppData.Kind~}' }) ] } }) ] }, async (pPict, pAsked) =>
					{
						pPict.AppData.Kind = 'Novel';
						const tmpOwn = Object.assign({}, OWN_CLAUSE, { Value: '{~D:AppData.Kind~}', Hash: 'Own-1', RecordSet: 'Book' });
						const fOpened = async (pClauses) =>
						{
							pAsked.length = 0;
							await openLink(pPict, pClauses);
							await until(() => pAsked.some((pURL) => /^\/1\.0\/Books\/FilteredTo/.test(pURL)), 'The request');
							return [ pAsked.find((pURL) => /^\/1\.0\/Books\/FilteredTo/.test(pURL)), activeValues(pPict) ];
						};
						Expect((await fOpened([ Object.assign({}, TITLE_CLAUSE, { Value: 'x {~D:AppData.Kind~}' }) ]))[0]).to.include('%7B').and.to.not.include('Novel');
						for (const tmpClauses of [ [ tmpOwn ], [ tmpOwn, Object.assign({}, TITLE_CLAUSE, { Value: '{~x}' }) ] ])
						{
							const [ tmpRequest, tmpValues ] = await fOpened(tmpClauses);
							Expect(tmpRequest).to.include('Novel');
							Expect(tmpValues).to.deep.equal([ tmpOwn.Value, `${ BRACE }~x}` ].slice(0, tmpClauses.length));
						}
						// One that is typed on that page, beside the text of the link.
						pPict.Bundle._ActiveFilterState.Book.FilterClauses.push(Object.assign({}, TITLE_CLAUSE, { Value: 'typed {~D:AppData.Kind~}' }));
						pAsked.length = 0;
						await pPict.providers['RSP-Provider-Book'].getRecords({ RecordSet: 'Book', Offset: 0, PageSize: 5 });
						Expect(pAsked[0]).to.include(pEscaped ? 'typed %7B~D:AppData.Kind' : 'typed Novel').and.to.include('%7B~x}');
					}));

				test(
					'a quick filter with a list of values finds the text of a link among them, and one that depends on it asks for that text',
					() => withApp({ RecordSetEscapeText: pEscaped, DefaultRecordSetConfigurations: [ buildRecordSet('Book',
						{
							QuickFilters: [ 'Genre', 'Code' ],
							FieldFilterClauses:
							{
								Genre: [ { ClauseKey: 'Kinds', FilterKey: 'Genre', Type: 'DistinctSelectedValueList', Label: 'Kind', FilterByColumn: 'Genre' } ],
								Code: [ { ClauseKey: 'Codes', FilterKey: 'Code', Type: 'DistinctSelectedValueList', Label: 'Code', FilterByColumn: 'Code', DistinctFilter: 'FBV~Deleted~EQ~0', CascadeFrom: [ 'Genre' ] } ],
							},
						}) ] }, async (pPict) =>
					{
						const tmpProvider = pPict.providers['RSP-Provider-Book'];
						/** @type {Record<string, Array<any>>} */
						const tmpChosen = {};
						pPict.providers['Pict-Section-Picker'] = { createPicker: (pHash) => ({ render: () => {}, setValue: (pValues) => { tmpChosen[pHash] = pValues; } }) };
						tmpProvider._scopeDistinctCache = { Genre: [ '<b>Novel', 'Poem', 7 ] };
						const tmpAsked = sinon.stub(tmpProvider, 'getRecordSetColumnDistinct');
						const tmpClause = Object.assign({}, tmpProvider.options.FieldFilterClauses.Genre[0], { RecordSet: 'Book', Hash: 'Kind-1', QuickFilter: true, QuickFilterKey: 'Quick-Genre' });
						await openLink(pPict, [ Object.assign({}, tmpClause, { Values: [ '<b>Novel', 7, '<i>Other', '{~x', 'Poem' ] }), TITLE_CLAUSE ]);
						const fActive = () => pPict.Bundle._ActiveFilterState.Book.FilterClauses[0].Values;
						Expect(fActive()).to.deep.equal([ `${ LT }b>Novel`, 7, `${ LT }i>Other`, `${ BRACE }~x`, 'Poem' ]);
						await until(() => tmpChosen['Quick-Distinct-Book-Genre'], 'The picker');
						Expect(tmpChosen['Quick-Distinct-Book-Genre']).to.deep.equal([ '<b>Novel', 7, `${ LT }i>Other`, `${ BRACE }~x`, 'Poem' ], 'What it can choose is the text of the records.');
						Expect(tmpAsked.lastCall.args.slice(0, 2)).to.deep.equal([ 'Code', { Filter: 'FBV~Deleted~EQ~0~FBL~Genre~INN~<b>Novel,7,<i>Other,%7B~x,Poem' } ]);
						Expect(pPict.views['PRSP-Filters'].resolveCascadedDistinctFilter(tmpProvider, { CascadeFrom: [ 'Genre' ] })).to.equal('FBL~Genre~INN~<b>Novel,7,<i>Other,%7B~x,Poem');
						// The same filter in the drawer.
						Expect(pPict.views['PRSP-FilterType-DistinctSelectedValueList']._resolveDistinctFilter({ CascadeFrom: [ 'Genre' ] }, tmpProvider)).to.equal('FBL~Genre~INN~<b>Novel,7,<i>Other,%7B~x,Poem');
						// A provider of the app's own can say that nothing is chosen in another way.
						const tmpNothing = sinon.stub(tmpProvider, 'getQuickFilterEntityValue');
						for (const tmpValue of [ null, 'Poem' ])
						{
							tmpNothing.returns(tmpValue);
							tmpChosen['Quick-Distinct-Book-Genre'] = undefined;
							pPict.views['PRSP-Filters']._renderQuickFilters('Book', 'List');
							Expect(tmpChosen['Quick-Distinct-Book-Genre']).to.deep.equal([]);
						}
					}));

				test(
					'the bar of the filters has the name of the page as a plain text in its scripts',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						// A route of the app's own can hold any text there, and show a list of this module.
						await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: 'x' }) ]);
						await until(quickBox, 'The bar');
						const tmpRouter = pPict.providers.PictRouter.router;
						for (const [ tmpPage, tmpName ] of [ [ 'x\'-(pwned())-\'', 'x-(pwned())-' ], [ 'x");pwned();("', 'x);pwned();(' ], [ 'Q&A', 'Q&A' ], [ 'a &b', 'a &b' ],
							[ 'x&#39;-y', 'x#39;-y' ], [ 'x&apos;-y', 'xapos;-y' ], [ 'x&ltb', 'xltb' ], [ 'x&GTb', 'xGTb' ], [ 'x&quotb', 'xquotb' ], [ 'x&ampquot;', 'xampquot;' ], [ 'x&amp', 'xamp' ], [ 'x&AMPb', 'xAMPb' ], [ 'Specific Dashboard', 'Specific Dashboard' ], [ undefined, 'List' ] ])
						{
							sinon.stub(tmpRouter, 'current').value([ { url: (tmpPage === undefined) ? 'PSRS/Book' : `PSRS/Book/${ tmpPage }` } ]);
							pPict.views['PRSP-Filters'].onAfterRender({ RenderableHash: 'Own' });
							const tmpScript = quickBox().getAttribute('onchange');
							Expect(tmpScript).to.include(`'${ tmpName }'`);
							type(pPict, quickBox(), 'y');
							tmpRouter.current = undefined;
							sinon.restore();
						}
					}));

				test(
					'a provider of the app\'s own that cannot say its filters before it has the schema is asked again',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						for (const tmpMethods of [ [ 'getConfiguredFilterClauses', 'getFilterSchema' ], [ 'getFilterSchemaKeys' ], [ 'getStandardFilterTemplates' ] ])
						{
							const tmpProvider = { options: {}, getRecordSchema: sinon.spy(async () => { tmpProvider.isThere = true; return {}; }) };
							const tmpAnswers = { getConfiguredFilterClauses: [ { Label: '<b>own</b>' } ], getFilterSchema: {}, getFilterSchemaKeys: [ '<b>' ], getStandardFilterTemplates: [ { ExternalRecordDisplayTemplate: '<b>own</b>' } ] };
							tmpMethods.forEach((pMethod) => { tmpProvider[pMethod] = () => { if (!tmpProvider.isThere) { throw new Error('not yet'); } return tmpAnswers[pMethod]; }; });
							pPict.providers['RSP-Provider-Later'] = tmpProvider;
							const tmpOwn = { getConfiguredFilterClauses: { Label: '<b>own</b>' }, getFilterSchemaKeys: { QuickFilterKey: 'Quick-<b>' }, getStandardFilterTemplates: { ExternalRecordDisplayTemplate: '<b>own</b>' } }[tmpMethods[0]];
							const tmpClause = Object.assign({ Type: 'StringMatch', FilterByColumn: 'Title', RecordSet: 'Later', Value: 'x' }, tmpOwn);
							Expect(await fOpen(pPict, [ tmpClause ], 'Later')).to.deep.equal([ tmpClause ], tmpMethods[0]);
							Expect(tmpProvider.getRecordSchema.callCount).to.equal(1, tmpMethods[0]);
							// One that never can: the link is checked without it, and the page opens.
							tmpMethods.forEach((pMethod) => { tmpProvider[pMethod] = () => { throw new Error('never'); }; });
							const [ tmpPlain ] = await fOpen(pPict, [ tmpClause ], 'Later');
							Expect(JSON.stringify(tmpPlain)).to.not.include('<b>');
							Expect(tmpPlain.Value).to.equal('x');
						}
						// The only thing to learn from it is that a text is one of the app's own.
						const tmpProvider = { options: {}, getRecordSchema: async () => { tmpProvider.isThere = true; return {}; } };
						tmpProvider.getConfiguredFilterClauses = () => { if (!tmpProvider.isThere) { throw new Error('not yet'); } return [ { Value: 'a <b> c' } ]; };
						pPict.providers['RSP-Provider-Later'] = tmpProvider;
						for (const [ tmpText, tmpOnPage ] of [ [ 'a <b> c', 'a <b> c' ], [ 'a <b> d', `a ${ LT }b> d` ] ])
						{
							tmpProvider.isThere = false;
							pPict.views['PRSP-Filters']._loadedProviders.delete(tmpProvider);
							Expect((await fOpen(pPict, [ Object.assign({}, TITLE_CLAUSE, { RecordSet: 'Later', Value: tmpText }) ], 'Later'))[0].Value).to.equal(tmpOnPage);
						}
					}));

				test(
					'a provider of the app\'s own is asked for the filters of its columns only when its schema is there, so it can keep its first answer',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						const tmpOwn = { ClauseKey: 'OfColumn', FilterKey: 'Genre', Type: 'StringMatch', Label: '<b>Kind</b>', FilterByColumn: 'Genre' };
						/** @type {any} */
						const tmpForeign = { options: {}, getRecordSchema: async () => { tmpForeign._Schema = {}; return {}; } };
						pPict.providers['RSP-Provider-Book']._Schema = null;
						// One that extends the module's, and one that does not.
						for (const tmpProvider of [ pPict.providers['RSP-Provider-Book'], tmpForeign ])
						{
							pPict.providers['RSP-Provider-Book'] = tmpProvider;
							/** @type {Record<string, any>} */
							const tmpAnswers = {};
							const fKeep = (pMethod, pBefore, pAfter) => { tmpProvider[pMethod] = () => { tmpAnswers[pMethod] = tmpAnswers[pMethod] || (tmpProvider._Schema ? pAfter : pBefore); return tmpAnswers[pMethod]; }; };
							fKeep('getFilterSchema', {}, { Genre: { AvailableClauses: [ tmpOwn ] }, Nothing: undefined });
							fKeep('getFilterSchemaKeys', [], [ '<Genre>' ]);
							const tmpClause = Object.assign({}, tmpOwn, { Value: 'x', QuickFilterKey: 'Quick-<Genre>' });
							// Neither this link nor a second one learns it wrong.
							for (let i = 0; i < 2; i++)
							{
								Expect(await fOpen(pPict, [ tmpClause ])).to.deep.equal([ tmpClause ]);
							}
							Expect([ Object.keys(tmpProvider.getFilterSchema()), tmpProvider.getFilterSchemaKeys() ]).to.deep.equal([ [ 'Genre', 'Nothing' ], [ '<Genre>' ] ]);
						}
					}));

				test(
					'the place that an input writes to comes out of a link only when it is in its own filter',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						const fForms = async (...pNotes) => (await fOpen(pPict, pNotes.map((pNote, pIndex) => Object.assign({}, OWN_CLAUSE, { Hash: `Own-${ pIndex }`, RecordSet: 'Book', Value: 'x', PictForm: pNote })))).map((pClause) => pClause.PictForm);
						const fPlace = (pIndex, pMore) => `_ActiveFilterState[Book].FilterClauses[${ pIndex }].${ pMore || 'Value' }`;
						const fNotes = (pAddress, pMore) => Object.assign({}, OWN_CLAUSE.PictForm, { InformaryDataAddress: pAddress, GroupIndex: 0, Row: 0, InputIndex: 3 }, pMore);
						// What the page of the same filters has written: it comes out as it went in, with its keys in the same order, so a saved filter is found again.
						const tmpSame = [ fNotes(fPlace(0)), fNotes(fPlace(1, 'Values.Start')), { InformaryDataAddress: fPlace(2).replace('[Book]', '[`Book`]'), GroupIndex: 0, Row: 0, InputHint: '<i>Hint</i>' } ];
						Expect(JSON.stringify(await fForms(...tmpSame))).to.equal(JSON.stringify(tmpSame));
						Expect(await fForms(OWN_CLAUSE.PictForm)).to.deep.equal([ OWN_CLAUSE.PictForm ]);
						// Any other place: the input makes its notes again. With them, it would write the text of the link there.
						for (const tmpNote of
							[
								fNotes(fPlace(1)), fNotes(fPlace(10)), fNotes(fPlace(0).replace('Book', 'Author')), fNotes(fPlace(0).replace('Book', '[Book]')), fNotes(fPlace(0).replace('Book', 'Bo`ok')), fNotes('AppData.Name'), fNotes(''), fNotes(undefined), fNotes(5), fNotes([ fPlace(0) ]),
								fNotes(fPlace(0, 'Label')), fNotes(fPlace(0, 'PictForm.Template')), fNotes(fPlace(0, 'constructor')), fNotes(fPlace(0, '__proto__.x')), fNotes(fPlace(0, 'Value.__proto__.x')), fNotes(fPlace(0, 'Values.constructor')), fNotes(fPlace(0, 'Value"onclick="pwned()')), fNotes(fPlace(0, 'Value[0]')), fNotes(fPlace(0, 'Value.call()')), fNotes(`${ fPlace(0) }.`), fNotes(`x${ fPlace(0) }`),
								fNotes(fPlace(0), { GroupIndex: 1 }), fNotes(fPlace(0), { GroupIndex: '0' }), fNotes(fPlace(0), { Row: 5 }), fNotes(fPlace(0), { Row: '<i>' }), fNotes(fPlace(0), { InputIndex: '3' }), fNotes(fPlace(0), { InputIndex: 1.5 }), fNotes(fPlace(0), { InputIndex: null }),
								{ InputHint: '<i>Hint</i>', InputIndex: 0 }, { InputHint: '<i>Hint</i>', GroupIndex: 0, Row: 0 },
							])
						{
							Expect(await fForms(tmpNote)).to.deep.equal([ OWN_CLAUSE.PictForm ], JSON.stringify(tmpNote));
						}
						// What is no object is nothing that the app has.
						for (const tmpOdd of [ 'InformaryDataAddress', 5, [ 'Row' ] ].concat(pEscaped ? [ null ] : []))
						{
							Expect(await fForms(tmpOdd)).to.deep.equal([ OWN_CLAUSE.PictForm ], JSON.stringify(tmpOdd));
						}
						Expect((await fOpen(pPict, [ Object.assign({}, TITLE_CLAUSE, { PictForm: null }) ]))[0].PictForm).to.equal(pEscaped ? undefined : null);
						// Another filter with an input like one of the app's keeps it, and only loses the notes.
						const [ tmpAlike ] = await fOpen(pPict, [ Object.assign({}, TITLE_CLAUSE, { ClauseKey: 'Alike', PictForm: fNotes('AppData.Name') }) ]);
						Expect(tmpAlike.PictForm).to.deep.equal(OWN_CLAUSE.PictForm);
					}));

				test(
					'a saved filter is the current one also when its input has been drawn',
					() => withApp({ RecordSetEscapeText: pEscaped, DefaultRecordSetConfigurations: [ buildRecordSet('Book', { FieldFilterClauses: { Genre: [ Object.assign({}, OWN_CLAUSE, { Label: 'Kind' }) ] } }) ] }, async (pPict, pAsked) =>
					{
						const tmpOwn = Object.assign({}, OWN_CLAUSE, { Label: 'Kind', RecordSet: 'Book' });
						await openLink(pPict, [ Object.assign({}, tmpOwn, { Hash: 'Own-1', Value: 'Novel' }), Object.assign({}, tmpOwn, { Hash: 'Own-2', Value: 'No' }) ]);
						await until(() => drawerBoxes().length === 2, 'The boxes');
						type(pPict, drawerBoxes()[1], 'Nov');
						const { Address: tmpAddress } = await search(pPict, pAsked);
						await until(() => drawerBoxes().length === 2, 'The boxes again');
						// The menu of the saved filters compares this one with those that it has.
						const tmpView = pPict.views['PRSP-Filters'];
						const fNow = async () => encodeURIComponent(await tmpView.serializeFilterExperience(pPict.Bundle._ActiveFilterState.Book.FilterClauses));
						const tmpSaved = tmpAddress.split('/').pop();
						Expect(await fNow()).to.equal(tmpSaved);
						// In a new window the address is a link, and the page makes the same one of it.
						tmpView._ownExperiences.clear();
						pPict.Bundle._ActiveFilterState = {};
						await tmpView.applyFilterExperience(decodeURIComponent(tmpSaved), 'Book');
						Expect(pPict.Bundle._ActiveFilterState.Book.FilterClauses[1].PictForm.InformaryDataAddress).to.include('FilterClauses[1].Value');
						Expect(await fNow()).to.equal(tmpSaved);
					}));

				test(
					'a filter bar of the app\'s own without applyFilterExperience() opens a link as before',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						for (const tmpPage of [ 'List', 'Dashboard', 'BulkDelete' ])
						{
							const tmpView = pPict.views['PRSP-Filters'];
							const tmpAsked = [];
							tmpView.applyFilterExperience = undefined;
							tmpView.deserializeFilterExperience = async (pExperience, pRecordSet) => { tmpAsked.push(pRecordSet); return (pExperience && tmpAsked.length < 9) ? [ Object.assign({}, TITLE_CLAUSE, { Value: tmpPage }) ] : null; };
							pPict.Bundle._ActiveFilterState = {};
							await openLink(pPict, [], tmpPage);
							Expect(pPict.Bundle._ActiveFilterState.Book.FilterClauses[0].Value).to.equal(tmpPage);
							Expect(tmpAsked).to.include('Book');
							// An address without filters leaves the ones that are on, and so does one in which the filter bar finds nothing.
							for (const tmpAddress of [ '', `/FilterExperience/${ encodeURIComponent(await linkTo(pPict, [ TITLE_CLAUSE ])) }` ])
							{
								tmpAsked.length = 9;
								document.getElementById('PRSP_Container').innerHTML = '';
								pPict.providers.RecordSetRouter.navigate(`/PSRS/Book/${ tmpPage }${ tmpAddress }`);
								await until(() => document.querySelector('.prsp-filter'), 'The page again');
								Expect(tmpAsked.length > 9).to.equal(tmpAddress !== '');
								Expect(pPict.Bundle._ActiveFilterState.Book.FilterClauses[0].Value).to.equal(tmpPage);
							}
							delete tmpView.applyFilterExperience;
							delete tmpView.deserializeFilterExperience;
						}
					}));

				test(
					'a filter is drawn by the view that its two names stand for, or by that of the first one',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						const libStringMatch = pPict.views['PRSP-FilterType-StringMatch'].constructor;
						for (const tmpName of [ 'StringMatch-Fancy', 'Plain' ])
						{
							pPict.TemplateProvider.addTemplate(`Own-${ tmpName }`, `<p class="own-view">${ tmpName }: {~PRSP-Text:D:Record.Value~}</p>`);
							pPict.addView(`PRSP-FilterType-${ tmpName }`, {}, class extends libStringMatch { getFilterFormTemplate() { return `Own-${ tmpName }`; } });
						}
						for (const [ tmpNames, tmpDrawn ] of [ [ { CustomFilterViewHash: 'Fancy' }, 'StringMatch-Fancy' ], [ { FilterRenderType: 'Plain' }, 'Plain' ], [ { FilterRenderType: 'Plain', CustomFilterViewHash: 'Fancy' }, 'Plain' ], [ { CustomFilterViewHash: 'Unknown' }, null ] ])
						{
							pPict.Bundle._ActiveFilterState = {};
							document.getElementById('PRSP_Container').innerHTML = '';
							await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, tmpNames, { Value: '<i>x</i>' }) ]);
							Expect([ ...document.querySelectorAll('.own-view') ].map((pElement) => pElement.textContent)).to.deep.equal(tmpDrawn ? [ `${ tmpDrawn }: ${ LT }i>x${ LT }/i>` ] : [], JSON.stringify(tmpNames));
						}
					}));

				test(
					'of two filters of the app\'s with the same two keys, the first one counts',
					() => withApp({ RecordSetEscapeText: pEscaped, DefaultRecordSetConfigurations: [ buildRecordSet('Book', { FieldFilterClauses: { Genre: [ 'first', 'second' ].map((pHint) => Object.assign({}, OWN_CLAUSE, { PictForm: { InputHint: pHint } })) } }) ] }, async (pPict) =>
					{
						Expect((await fOpen(pPict, [ Object.assign({}, OWN_CLAUSE, { PictForm: { InputHint: 'of the link' } }) ]))[0].PictForm).to.deep.equal({ InputHint: 'first' });
					}));

				test(
					'what the app\'s code gives a filter of a link stays when the page makes its next address',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict, pAsked) =>
					{
						await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: '{~x}' }) ]);
						pPict.Bundle._ActiveFilterState.Book.FilterClauses[0].Label = '<b>of the app</b>';
						await search(pPict, pAsked);
						Expect(pPict.Bundle._ActiveFilterState.Book.FilterClauses.map((pClause) => [ pClause.Label, pClause.Value ])).to.deep.equal([ [ '<b>of the app</b>', `${ BRACE }~x}` ] ]);
					}));

				test(
					'the address of another record set of the app\'s is the app\'s in a filter for linked records',
					() => withApp({ RecordSetEscapeText: pEscaped, DefaultRecordSetConfigurations: [ buildRecordSet('Book', { FieldFilterClauses: { IDAuthor: [ OWN_LINK_CLAUSE ] } }), buildRecordSet('Author', { RecordSetURLPrefix: '/people/1.0/' }) ] }, async (pPict) =>
					{
						// This one has files, and no records.
						pPict.providers.Files = { options: { URLPrefix: '/files/' } };
						for (const [ tmpPrefix, tmpExpected ] of [ [ '/files/', undefined ], [ '/people/1.0/', '/people/1.0/' ], [ '/1.0/', '/1.0/' ], [ 'http://127.0.0.1:9/', undefined ], [ '//127.0.0.1:9/1.0/', undefined ], [ '/other/', undefined ] ])
						{
							Expect((await fOpen(pPict, [ Object.assign({}, OWN_LINK_CLAUSE, { ClauseKey: 'Made', URLPrefix: tmpPrefix }) ]))[0].URLPrefix).to.equal(tmpExpected, tmpPrefix);
						}
					}));

				test(
					'a filter without a record set, or with one that is not there, is one of the page\'s',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						for (const [ tmpRecordSet, tmpExpected ] of [ [ null, 'Book' ], [ '', 'Book' ], [ 0, 'Book' ], [ 'Nobody', 'Book' ], [ 'Bo<ok', 'Book' ], [ 'Author', pEscaped ? 'Book' : 'Author' ] ])
						{
							Expect((await fOpen(pPict, [ Object.assign({}, TITLE_CLAUSE, { RecordSet: tmpRecordSet, Value: 'x' }) ]))[0].RecordSet).to.equal(tmpExpected, JSON.stringify(tmpRecordSet));
						}
					}));

				test(
					'a provider of the app\'s own that fails does not stop the page or its link, whatever it fails with',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						const tmpWarn = sinon.stub(pPict.log, 'warn');
						const tmpTrace = sinon.stub(pPict.log, 'trace');
						for (const [ tmpReason, tmpText ] of [ [ new Error('not yet'), 'not yet' ], [ 'no server', 'no server' ], [ undefined, 'undefined' ] ])
						{
							pPict.providers['RSP-Provider-Own'] = { options: { RecordSet: 'Own' }, getRecordSchema: () => Promise.reject(tmpReason), getQuickFilterDefinitions: () => [], getStandardFilterTemplates: () => { throw tmpReason; } };
							await pPict.views['PRSP-Filters'].seedDefaultFilterClauses('Own');
							Expect(tmpWarn.lastCall.args[0]).to.equal(`[PRSP-Filters] Could not seed default filter clauses for [Own]: ${ tmpText }`);
							Expect((await fOpen(pPict, [ Object.assign({}, TITLE_CLAUSE, { Label: '<b>' }) ], 'Own'))[0].Label).to.equal('\uFF1Cb\uFF1E');
							Expect(tmpWarn.lastCall.args[0]).to.equal(`[PRSP-Filters] The filters of a link are checked without the schema of [Own]: ${ tmpText }`);
							Expect(tmpTrace.lastCall.args[0]).to.equal(`[PRSP-Filters] The filters of a link are checked without getStandardFilterTemplates() of [Own]: ${ tmpText }`);
						}
					}));

				test(
					'a link for a record set without a provider of this module is checked too',
					() => withApp({ RecordSetEscapeText: pEscaped }, async (pPict) =>
					{
						pPict.providers['RSP-Provider-Custom'] = { getRecordSchema: () => Promise.reject(new Error('no schema')) };
						pPict.providers['RSP-Provider-Small'] = {};
						const tmpWarn = sinon.stub(pPict.log, 'warn');
						for (const tmpRecordSet of [ 'Custom', 'Small', 'Nobody', null ])
						{
							tmpWarn.resetHistory();
							const [ tmpClause ] = await fOpen(pPict, [ Object.assign({}, TITLE_CLAUSE, { RecordSet: 'Custom', Label: '<i>', Value: '<i>' }) ], tmpRecordSet);
							// Without the option, the name of another record set of the app's stays.
							Expect([ tmpClause.Label, tmpClause.Value, tmpClause.RecordSet ]).to.deep.equal([ '\uFF1Ci\uFF1E', `${ LT }i>`, (pEscaped && tmpRecordSet) || 'Custom' ]);
							Expect(tmpWarn.called).to.equal([ 'Custom', null ].includes(tmpRecordSet), 'Only a provider that fails is worth a line in the log.');
							const [ tmpNobodys ] = await fOpen(pPict, [ Object.assign({}, TITLE_CLAUSE, { RecordSet: '__proto__' }) ], tmpRecordSet);
							Expect(tmpNobodys.RecordSet).to.equal(tmpRecordSet || '__proto__');
						}
						// Without a record set to go by, it is the one that the link names.
						Expect((await fOpen(pPict, [ Object.assign({}, OWN_CLAUSE, { RecordSet: 'Book' }) ], null))[0].Label).to.equal(OWN_CLAUSE.Label);
					}));
			}
		));

		test(
			'with RecordSetEscapeText, the log names a JSON editor whose buttons this version does not know',
			() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
			{
				/** @type {Array<string>} */
				const tmpWarnings = [];
				sinon.stub(pPict.log, 'warn').callsFake((pText) => { tmpWarnings.push(pText); });
				const fSecure = () => pPict.views['RSP-RecordSet-Read']._secureObjectEditors();
				const fEditor = (...pButtons) => ({ options: { MacroTemplates: { Node: Object.assign({ RowOpen: '<div data-path="{~D:Record.EscapedPath~}">' }, pButtons) } }, marshalToView: () => {} });
				const KNOWN = '<i onclick="open(\'{~D:Record.EscapedPath~}\')">';
				pPict.views['Pict-Input-ObjectEditor-Known'] = fEditor(KNOWN, KNOWN.replace('EscapedPath', 'EscapedArrayPath'));
				pPict.views['Pict-Input-ObjectEditor-Repaired'] = fEditor('<b data-path="{~D:Record.EscapedPath~}"><i onclick="open(this.dataset.path)" data-path="{~D:Record.EscapedPath~}"></i></b>');
				fSecure();
				fSecure();
				Expect(tmpWarnings).to.deep.equal([]);
				for (const [ tmpName, tmpButton ] of
					[
						[ 'Tag', KNOWN.replace('~D:', '~Data:') ],
						[ 'Quote', KNOWN.replace(/'/g, '&quot;') ],
						[ 'Array', KNOWN.replace('~D:Record.EscapedPath', '~Data:Record.EscapedArrayPath') ],
						[ 'Single', '<i onclick=\'open("{~D:Record.EscapedPath~}")\'>' ],
						[ 'Bare', '<i data-path="{~D:Record.EscapedPath~}" onclick=open(`{~D:Record.EscapedPath~}`)>' ],
					])
				{
					// Beside a button that is known.
					pPict.views[`Pict-Input-ObjectEditor-${ tmpName }`] = fEditor(KNOWN, tmpButton);
					fSecure();
					Expect(tmpWarnings.length).to.equal(1, tmpName);
					Expect(tmpWarnings.pop()).to.include(`Pict-Input-ObjectEditor-${ tmpName }`);
					delete pPict.views[`Pict-Input-ObjectEditor-${ tmpName }`];
				}
			}));
	}
);
