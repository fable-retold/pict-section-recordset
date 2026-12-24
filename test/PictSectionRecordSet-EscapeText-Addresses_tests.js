/*
	RecordSetEscapeText and what a page takes from its address.

	A link can turn filters on and register a record set, and whoever makes the link decides what it says. A filter is more
	than what to look for: it brings its label, the template that shows a chosen record, the input for its value. What it
	looks for ends up in the request, whose text pict evaluates as a template. Without the option all of that is taken as it
	comes. With it, what to look for is taken to the letter, and the rest comes from the app's own filters.
*/

const libBrowserEnv = require('browser-env');

const sinon = require('sinon');
const Chai = require('chai');
const Expect = Chai.expect;

const libPict = require('pict');

const libPictSectionRecordSet = require('../source/Pict-Section-RecordSet.js');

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
		_Application.testDone = () => Promise.resolve().then(() => fReady(_Pict, tmpAsked)).then(fResolve, fReject);
		_Application.initialize();
	});
}

/**
 * @param {() => any} fIsDone
 * @param {string} pWhat - What is waited for.
 */
async function until(fIsDone, pWhat)
{
	for (const tmpStop = Date.now() + 1500; !fIsDone();)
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
 * Open a page of the books with the filters of a link, and wait for its rows.
 * @param {any} pPict
 * @param {Array<Record<string, any>>} pClauses
 * @param {string} [pPage]
 */
async function openLink(pPict, pClauses, pPage)
{
	const tmpLink = await linkTo(pPict, pClauses);
	pPict.providers.RecordSetRouter.navigate(`/PSRS/Book/${ pPage || 'List' }/FilterExperience/${ encodeURIComponent(tmpLink) }`);
	await until(() => document.querySelector('.prsp-filters-clauses .prsp-filter') || document.querySelector('.prsp-filter'), 'The filter of the link');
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
		});

		for (const tmpEscaped of [ false, true ])
		{
			const tmpSettings = { RecordSetEscapeText: tmpEscaped };
			const tmpWith = tmpEscaped ? 'with RecordSetEscapeText' : 'as it was before';

			for (const tmpPage of [ 'List', 'Dashboard', 'BulkDelete' ])
			{
				test(
					`${ tmpPage }, ${ tmpWith }: the filter of a link ${ tmpEscaped ? 'has the label and the input of the app' : 'is drawn as the link says' }`,
					() => withApp(tmpSettings, async (pPict) =>
					{
						await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Label: `Label ${ HOSTILE_TEXT }`, PictForm: { InputType: 'HTML' }, Value: 'Plain<img src=y>' }) ], tmpPage);
						const tmpFilter = document.querySelector('.prsp-filter');
						Expect(tmpFilter.querySelectorAll('img').length).to.equal(tmpEscaped ? 0 : 2);
						if (tmpEscaped)
						{
							Expect(tmpFilter.textContent).to.include('Label img src=x onerror=alert(1)');
							await until(() => tmpFilter.querySelector('input[type=text], input:not([type])')?.value, 'The value of the filter');
							Expect(tmpFilter.querySelector('input[type=text], input:not([type])').value).to.equal('Plain<img src=y>', 'What to look for stays as it is.');
						}
					}));

				test(
					`${ tmpPage }, ${ tmpWith }: a template in the value of a filter from a link is ${ tmpEscaped ? 'text' : 'evaluated' }`,
					() => withApp(tmpSettings, async (pPict, pAsked) =>
					{
						for (const tmpClause of
							[
								{ Value: '{~D:AppData.call()~}' },
								{ Type: 'StringRange', Values: { Start: '{ {~D:AppData.call()~}', End: 'z' } },
								{ Type: 'DistinctSelectedValueList', Values: [ '{D:AppData.call()}' ] },
								{ Type: 'RawFilter', Value: 'FBV~Title~EQ~{~D:AppData.call()~}' },
								{ FilterByColumn: '{~D:AppData.call()~}', Value: 'x' },
							])
						{
							pPict.AppData.called = 0;
							pAsked.length = 0;
							await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, tmpClause) ], tmpPage);
							await until(() => pAsked.some((pURL) => /^\/1\.0\/Books\/(?!Count|Distinct)/.test(pURL)), 'The request');
							Expect(pPict.AppData.called > 0).to.equal(!tmpEscaped && (tmpClause.Type !== 'DistinctSelectedValueList'), JSON.stringify(tmpClause));
							if (tmpEscaped)
							{
								Expect(pAsked.join(' ')).to.not.include('{');
							}
							pPict.providers.RecordSetRouter.navigate('/PSRS/Author/List');
							await until(() => document.getElementById('PRSP_Container').textContent.includes('Text for an ID'), 'The other list');
						}
					}));
			}

			test(
				`${ tmpWith }: a text with a brace is found, whether it is typed or comes with a link`,
				() => withApp(tmpSettings, async (pPict, pAsked) =>
				{
					await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: 'A {brace}' }) ]);
					await until(() => document.querySelectorAll('#PRSP_Container tbody a[data-prsp-default]').length === 1, 'The record');
					Expect(document.querySelector('#PRSP_Container tbody').textContent).to.include('A {brace} & more');
					Expect(pAsked.filter((pURL) => /Title~LK~/.test(pURL)).every((pURL) => pURL.includes(tmpEscaped ? '%25A %7Bbrace}%25' : '%25A {brace}%25'))).to.equal(true);
					const fFilter = () => pPict.Bundle._ActiveFilterState.Book.FilterClauses[0];
					Expect(fFilter().Value).to.equal('A {brace}', 'The filter itself keeps its text.');

					// pict encodes the values of this one itself.
					await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Type: 'DistinctSelectedValueList', Values: [ 'A {brace} & more' ] }) ]);
					await until(() => fFilter().Type === 'DistinctSelectedValueList', 'The other filter');
					const tmpFound = await pPict.providers['RSP-Provider-Book'].getRecords({ Entity: 'Book', RecordSet: 'Book' });
					Expect(tmpFound.Records.map((pBook) => pBook.IDBook)).to.deep.equal([ 1 ]);
				}));

			test(
				`${ tmpWith }: an endpoint of the app's own gets the filters as they are`,
				() => withApp(Object.assign({ DefaultRecordSetConfigurations: [ buildRecordSet('Book', { FilterEndpointOverride: 'SearchBooks' }) ] }, tmpSettings), async (pPict) =>
				{
					/** @type {Array<any>} */
					const tmpPosted = [];
					sinon.stub(Object.getPrototypeOf(pPict.EntityProvider.restClient), 'postJSON').callsFake((pRequest, fCallback) =>
					{
						tmpPosted.push(pRequest);
						fCallback(null, { statusCode: 200 }, pRequest.url.endsWith('/Count') ? { Count: 0 } : []);
					});
					await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: 'A {brace}' }) ]);
					await until(() => tmpPosted.some((pRequest) => !pRequest.url.endsWith('/Count')), 'The request');
					tmpPosted.forEach((pRequest) => Expect(pRequest.body.Clauses[0].Value).to.equal('A {brace}'));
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
				`${ tmpWith }: a link ${ tmpEscaped ? 'registers a record set under a plain name only' : 'can register a record set under any name' }`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const tmpNames = [ `Books${ HOSTILE_KEY }`, '<img src=x>', 'a{~D:AppData.call()~}', 'a"b', 'a`b' ];
					const tmpPlainNames = [ 'MyBooks', 'My-Books_2', 'Bücher von 1900.x' ];
					for (const tmpName of tmpNames.concat(tmpPlainNames))
					{
						await pPict.PictSectionRecordSet.handleLoadDynamicRecordSetRoute({ data: { RecordSet: tmpName, Entity: 'Book' } });
						Expect(Boolean(pPict.providers[`RSP-Provider-${ tmpName }`])).to.equal(!tmpEscaped || tmpPlainNames.includes(tmpName), tmpName);
					}
					await pPict.PictSectionRecordSet.handleLoadDynamicRecordSetRoute({ data: { RecordSet: 'Plain', Entity: 'a"b' } });
					Expect(Boolean(pPict.providers['RSP-Provider-Plain'])).to.equal(!tmpEscaped, 'The name of the entity counts too.');
					// The app itself can name one as it likes.
					pPict.PictSectionRecordSet.loadRecordSetDynamically({ RecordSet: 'R&D "own"', RecordSetMeadowEntity: 'Book' }, 'Book');
					Expect(Boolean(pPict.providers['RSP-Provider-R&D "own"'])).to.equal(true);
				}));

			test(
				`${ tmpWith }: the boxes of the quick filters ${ tmpEscaped ? 'hold the exact text' : 'take the text as markup' }`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const tmpDate = '"><i class="foreign">';
					await openLink(pPict,
						[
							Object.assign({}, TITLE_CLAUSE, { Value: HOSTILE_TEXT.replace(/ \{.*/, ''), QuickFilter: true, QuickFilterKey: 'Quick-Title' }),
							Object.assign({}, TITLE_CLAUSE, { Hash: 'Title-2', Value: '' }),
							Object.assign({}, OWN_DATE_CLAUSE, { Hash: 'Date-1', RecordSet: 'Book', QuickFilter: true, QuickFilterKey: 'Quick-Code', Values: { Start: tmpDate, End: tmpDate } }),
						]);
					const tmpBox = document.querySelector('.prsp-quickfilter input');
					Expect(tmpBox.getAttribute('value')).to.equal(tmpEscaped ? HOSTILE_TEXT.replace(/ \{.*/, '') : '<img src=x onerror=alert(1)> & ');
					Expect(tmpBox.hasAttribute('sons"')).to.equal(!tmpEscaped);
					Expect(Array.from(document.querySelectorAll('.prsp-quickfilter-date')).map((pBox) => pBox.getAttribute('value'))).to.deep.equal(tmpEscaped ? [ tmpDate, tmpDate ] : [ '', '' ]);
					Expect(document.querySelectorAll('.prsp-quickfilter .foreign').length > 0).to.equal(!tmpEscaped);
				}));

			test(
				`${ tmpWith }: a filter of a type that the module does not know is shown as ${ tmpEscaped ? 'text' : 'markup' }`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Type: 'Nothing', Value: '<i class=foreign>' }) ]);
					Expect(document.querySelectorAll('.prsp-filter .foreign').length > 0).to.equal(!tmpEscaped);
				}));

			test(
				`${ tmpWith }: the name of a saved filter is ${ tmpEscaped ? 'text' : 'markup' } in the list of saved filters`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					const tmpName = 'Mine</option><option class="foreign">';
					window.localStorage.setItem('Filter_Meta_Book_List_x', JSON.stringify({ RecordSet: 'Book', ViewContext: 'List', FilterClauses: [], FilterDisplayName: tmpName, FilterExperienceHash: 'x" class="foreign' }));
					await openLink(pPict, [ Object.assign({}, TITLE_CLAUSE, { Value: 'Plain' }) ]);
					const fSelect = () => document.getElementById('FilterPersistenceView-StoredFiltersSelect');
					await until(() => fSelect() && (fSelect().options.length > 1), 'The list of saved filters');
					Expect(fSelect().querySelectorAll('.foreign').length > 0).to.equal(!tmpEscaped);
					if (tmpEscaped)
					{
						Expect([ fSelect().options[1].textContent, fSelect().options[1].value ]).to.deep.equal([ tmpName, 'x" class="foreign' ]);
					}
				}));

			test(
				`${ tmpWith }: a linked record whose ID is text ${ tmpEscaped ? 'can be chosen and taken out' : 'ends the script of its button' }`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					await openLink(pPict, [ Object.assign({}, OWN_LINK_CLAUSE, { Hash: 'Author-1', RecordSet: 'Book', SearchInputValue: 'Text" x="y' }) ]);
					const tmpSearch = document.querySelector('.prsp-filter input[id$=_Search_Value]');
					Expect(tmpSearch.getAttribute('value')).to.equal(tmpEscaped ? 'Text" x="y' : 'Text');
					tmpSearch.value = 'Text';
					click(pPict, document.querySelector('.prsp-filter [id$=_Button_Search]'));
					await until(() => document.querySelector('.prsp-filter [onclick*=handleAdd]'), 'The linked record');
					const fChosen = () => pPict.Bundle._ActiveFilterState.Book.FilterClauses[0].Values;
					if (!tmpEscaped)
					{
						Expect(() => click(pPict, document.querySelector('.prsp-filter [onclick*=handleAdd]'))).to.throw();
						return;
					}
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
				}));

			test(
				`${ tmpWith }: the name that a link gives a chosen record is ${ tmpEscaped ? 'text' : 'markup' } in a template of the app's own`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					await openLink(pPict, [ Object.assign({}, OWN_NAME_CLAUSE, { Hash: 'Name-1', RecordSet: 'Book', Values: [ 7 ], SelectedValues: [ { IDAuthor: 7, Name: `Name ${ HOSTILE_TEXT }` } ] }) ]);
					const tmpName = document.querySelector('.prsp-filter b.own');
					Expect(tmpName.querySelectorAll('img').length).to.equal(tmpEscaped ? 0 : 1);
					Expect(tmpName.textContent).to.equal(tmpEscaped ? `Name ${ HOSTILE_TEXT }` : `Name ${ HOSTILE_TEXT.replace(/<.*>/, '') }`);
					Expect(pPict.AppData.called).to.equal(0);
				}));

			test(
				`${ tmpWith }: the column of a linked record that a link asks for ${ tmpEscaped ? 'is a name' : 'can be a function of the record' }`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					await openLink(pPict, [ Object.assign({}, OWN_LINK_CLAUSE, { ClauseKey: 'Foreign', Label: 'Author (found)', ExternalFilterTableLookupColumn: 'toString()', Hash: 'Author-1', RecordSet: 'Book' }) ]);
					Expect(document.querySelector('.prsp-filter th').textContent).to.equal('Author (found)');
					document.querySelector('.prsp-filter input[id$=_Search_Value]').value = 'Text';
					click(pPict, document.querySelector('.prsp-filter [id$=_Button_Search]'));
					await until(() => document.querySelector('.prsp-filter [onclick*=handleAdd]'), 'The linked record');
					Expect(document.querySelector('.prsp-filter [onclick*=handleAdd]').getAttribute('onclick').includes('object Object')).to.equal(!tmpEscaped);
				}));

			test(
				`${ tmpWith }: a column that a link gives for the join to another record ${ tmpEscaped ? 'is a name' : 'can call a function of the page' }`,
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
					Expect(pPict.AppData.called > 0).to.equal(!tmpEscaped);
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
				`${ tmpWith }: the GUID in a link to a record that is not there is ${ tmpEscaped ? 'text' : 'markup' } in the heading`,
				() => withApp(tmpSettings, async (pPict) =>
				{
					pPict.providers.RecordSetRouter.navigate(`/PSRS/Author/View/${ encodeURIComponent(HOSTILE_TEXT) }`);
					await until(() => document.querySelector('h1.prsp-read-title'), 'The heading of the page');
					const tmpHeading = document.querySelector('h1.prsp-read-title');
					Expect(tmpHeading.querySelectorAll('img').length).to.equal(tmpEscaped ? 0 : 1);
					if (tmpEscaped)
					{
						Expect(tmpHeading.textContent).to.include(HOSTILE_TEXT);
					}
					Expect(pPict.AppData.called).to.equal(0);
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

		suite
		(
			'a link and the filters of the app, with RecordSetEscapeText',
			() =>
			{
				/**
				 * @param {any} pPict
				 * @param {any} pClauses
				 * @param {string} [pRecordSet]
				 */
				const fOpen = async (pPict, pClauses, pRecordSet) => pPict.views['PRSP-Filters'].deserializeFilterExperience(await linkTo(pPict, pClauses), (pRecordSet === undefined) ? 'Book' : pRecordSet);

				test(
					'without the option a link is taken as it is',
					() => withApp({}, async (pPict) =>
					{
						for (const tmpClauses of [ [ Object.assign({}, TITLE_CLAUSE, { Label: HOSTILE_TEXT, ClauseAddress: HOSTILE_KEY, PictForm: { InputType: 'HTML' } }), null ], { Not: 'a list' }, 5, null ])
						{
							Expect(await fOpen(pPict, tmpClauses)).to.deep.equal(tmpClauses);
						}
					}));

				test(
					'a filter that the app has comes out of a link as it went in',
					() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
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
						tmpClauses.forEach((pClause) => Object.assign(pClause, { Value: HOSTILE_TEXT, Values: [ HOSTILE_TEXT, 5 ], SelectedValues: [ { IDAuthor: 7, Name: HOSTILE_TEXT } ], SearchInputValue: HOSTILE_TEXT, StringArrayValue: HOSTILE_TEXT, Options: [ HOSTILE_TEXT ] }));
						const tmpSent = JSON.parse(JSON.stringify(tmpClauses));
						// Opened afresh: nothing is on yet.
						pPict.Bundle._ActiveFilterState = {};
						Expect(await fOpen(pPict, tmpSent)).to.deep.equal(tmpSent);
						const tmpAgain = pPict.views['PRSP-Filters'];
						Expect(await tmpAgain.deserializeFilterExperience(await tmpAgain.serializeFilterExperience(tmpSent), 'Book')).to.deep.equal(tmpSent);
					}));

				test(
					'a quick filter is in its box again when the page is opened from its address, whatever the name of its field is',
					() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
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
					() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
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
							Label: 'L img src=x onerror=alert(1)  Sons n co ~D:AppData.call()~', Hash: ';pwned;// x=i', Type: 'StringMatch];pwned;[', FilterByColumn: 'ix', RecordSet: 'Book', QuickFilterKey: 'Quick-i',
							MinimumLabel: 'ilow (or ^)/i', DisplayName: 'iname (or ^)/i', Placeholder: 'itext (or ^)/i', More: { Deep: [ 'i', 5, null, true ] },
						};
						Expect(tmpOwn).to.deep.equal(Object.assign({}, OWN_LINK_CLAUSE, { Values: [ 7 ] }, tmpPlain));
						Expect(tmpUnknown).to.deep.equal(Object.assign({ FilterKey: 'Nothing', ClauseKey: 'Nothing', Value: HOSTILE_TEXT }, tmpPlain), 'A filter that is not known stays on, or the list would show more than the link says.');
					}));

				test(
					'a link cannot hide its settings where a copy of the filter would inherit them',
					() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
					{
						const tmpText = JSON.stringify([ Object.assign({}, TITLE_CLAUSE, { Hidden: 0 }) ]).replace('"Hidden":0', '"__proto__":{"PictForm":{"InputType":"HTML"},"URLPrefix":"http://127.0.0.1:9/"}');
						const [ tmpClause ] = await fOpen(pPict, tmpText);
						Expect(Object.keys(tmpClause)).to.not.include('__proto__');
						const tmpCopy = Object.assign({}, tmpClause);
						Expect([ tmpCopy.PictForm, tmpCopy.URLPrefix ]).to.deep.equal([ undefined, undefined ]);
					}));

				test(
					'what is in a link in place of filters is left out',
					() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
					{
						for (const tmpNothing of [ { Not: 'a list' }, 5, null, '"text"', [ null, 5, 'text' ] ])
						{
							Expect(await fOpen(pPict, tmpNothing)).to.deep.equal([], JSON.stringify(tmpNothing));
						}
					}));

				test(
					'a filter that the app made in its code, or has among its FilterExperiences or FilterCriteria, keeps its markup',
					() => withApp({ RecordSetEscapeText: true, FilterCriteria: { Mine: [ { Type: 'StringMatch', Label: '<b>Criterion</b>', FilterByColumn: 'Title', Value: 'z' } ] } }, async (pPict) =>
					{
						const [ tmpCriterion ] = pPict.settings.FilterCriteria.Mine;
						const tmpMade = Object.assign({}, TITLE_CLAUSE, { ClauseKey: 'Made', Label: '<b>Made</b>', PictForm: { InputType: 'Templated', Template: '{~D:Record.Name~}' }, Value: 'x' });
						const tmpExperience = { Type: 'StringMatch', Label: '<b>Experience</b>', FilterByColumn: 'Title', Value: 'y' };
						pPict.Bundle._ActiveFilterState = { Book: { FilterClauses: [ tmpMade ] } };
						pPict.providers['RSP-Provider-Book']._Experiences = { Mine: { FilterClauses: [ tmpExperience ] } };
						Expect(await fOpen(pPict, [ tmpMade, tmpExperience, tmpCriterion ])).to.deep.equal([ tmpMade, tmpExperience, tmpCriterion ]);
						// Another record set does not have them.
						const tmpOther = await fOpen(pPict, [ tmpMade, tmpExperience ], 'Author');
						Expect(tmpOther.map((pClause) => [ pClause.Label, pClause.PictForm, pClause.Value ])).to.deep.equal([ [ 'bMade/b', undefined, 'x' ], [ 'bExperience/b', undefined, 'y' ] ]);
					}));

				test(
					'a filter in a link gets what the app has for the same column under the same key, and not what another filter has',
					() =>
					{
						const fFilter = (pField, pKey, pMore) => Object.assign({ FilterKey: pField, ClauseKey: pKey, Type: 'StringMatch', Label: `${ pField } ${ pKey }`, FilterByColumn: pField, ExternalRecordDisplayTemplate: `<i>${ pField } ${ pKey }</i>` }, pMore);
						const tmpFilters = [ fFilter('Genre', 'Short', { PictForm: { InputHint: 'Hint' } }), fFilter('Genre', 'Long'), fFilter('Title', 'Long'), fFilter('Title', 'Short') ];
						const tmpNamed = fFilter('Genre', 'Named', { Label: undefined, DisplayName: '<b>Named</b>' });
						const tmpFields = { Genre: [ tmpFilters[0], tmpFilters[1], tmpNamed ], Title: [ tmpFilters[2], tmpFilters[3] ] };
						return withApp({ RecordSetEscapeText: true, DefaultRecordSetConfigurations: [ buildRecordSet('Book', { FieldFilterClauses: tmpFields }) ] }, async (pPict) =>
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
						});
					});

				for (const [ tmpPage, tmpOwnColumns ] of [ [ 'List', false ], [ 'List', true ], [ 'Dashboard', false ], [ 'SpecificDashboard/Columns', true ], [ 'BulkDelete', false ] ])
				{
					test(
						`${ tmpPage }${ tmpOwnColumns ? ' with columns of the app\'s own' : '' }: a filter in a link counts as the app's when the link does not name the record set`,
						() => withApp(
							{
								RecordSetEscapeText: true, Manifests: { Columns: { Scope: 'Columns', Descriptors: { Title: { Name: 'Title', Hash: 'Title', PictDashboard: {} } } } },
								DefaultRecordSetConfigurations:
								[
									buildRecordSet('Book', Object.assign({ RecordSetAllowBulkDelete: true, FieldFilterClauses: { Genre: [ OWN_CLAUSE ] } },
										tmpOwnColumns ? { RecordSetListManifestOnly: true, RecordSetListDefaultManifest: 'Columns', RecordSetListManifests: [ 'Columns' ], RecordSetDashboardManifests: [ 'Columns' ] } : {})),
								],
							}, async (pPict) =>
						{
							await openLink(pPict, [ Object.assign({}, OWN_CLAUSE, { Hash: 'Own-1', Value: 'Novel' }) ], tmpPage);
							Expect(document.querySelectorAll('.prsp-filter b.own').length).to.equal(1);
							Expect(pPict.Bundle._ActiveFilterState.Book.FilterClauses[0].Label).to.equal(OWN_CLAUSE.Label);
						}));
				}

				test(
					'a filter that a provider of the app\'s own gives, or the app has among its Filters, keeps its label, its input and its template',
					() => withApp({ RecordSetEscapeText: true, Filters: { Named: [ { ClauseKey: 'Named', FilterKey: 'Named', Type: 'StringMatch', Label: '<b>Named</b>', FilterByColumn: 'Name' } ] } }, async (pPict) =>
					{
						const [ tmpNamed ] = pPict.settings.Filters.Named;
						const tmpGiven = { ClauseKey: 'Given', FilterKey: 'Name', Type: 'StringMatch', Label: '<b>Given</b>', FilterByColumn: 'Name', ExternalRecordDisplayTemplate: '<i>{~D:Record.Name~}</i>', PictForm: { InputType: 'Option' } };
						pPict.providers['RSP-Provider-Author'].getFilterSchema = () => ({ Name: { AvailableClauses: [ tmpGiven ] }, Country: {}, Nothing: undefined });
						Expect(await fOpen(pPict, [ tmpGiven, tmpNamed ], 'Author')).to.deep.equal([ tmpGiven, tmpNamed ]);
					}));

				test(
					'a link for a record set without a provider of this module is checked too',
					() => withApp({ RecordSetEscapeText: true }, async (pPict) =>
					{
						pPict.providers['RSP-Provider-Custom'] = { getRecordSchema: () => Promise.reject(new Error('no schema')) };
						pPict.providers['RSP-Provider-Small'] = {};
						for (const tmpRecordSet of [ 'Custom', 'Small', 'Nobody', null ])
						{
							const [ tmpClause ] = await fOpen(pPict, [ Object.assign({}, TITLE_CLAUSE, { RecordSet: 'Custom', Label: '<i>', Value: '<i>' }) ], tmpRecordSet);
							Expect([ tmpClause.Label, tmpClause.Value, tmpClause.RecordSet ]).to.deep.equal([ 'i', '<i>', tmpRecordSet || 'Custom' ]);
						}
						// Without a record set to go by, it is the one that the link names.
						Expect((await fOpen(pPict, [ Object.assign({}, OWN_CLAUSE, { RecordSet: 'Book' }) ], null))[0].Label).to.equal(OWN_CLAUSE.Label);
					}));
			}
		);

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
