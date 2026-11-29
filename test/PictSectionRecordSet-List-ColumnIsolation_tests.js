/*
	Regression tests: painting a list must not write into the app's record set configuration or manifests.

	RecordSetListColumns objects reach the list view by reference (the metacontroller's record set
	configuration is a shallow copy of the app's DefaultRecordSetConfigurations entry), and so do a
	registered manifest's TableCells (manifestDefinitions holds the app's settings.Manifests entries). The
	list used to fill its defaults into those objects, and _stampSortState then gave each one a slot array
	holding the object itself. Anything that serialized them afterwards threw "Converting circular structure
	to JSON": the record page's old {~DJ:Record~} dump, and the list's own log calls (fable-log stringifies
	the list data it is handed).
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

// The entity schema an app manifest bundles (retold-application-foundation-client hands it over as
// RecordSetSchema), so the provider never fetches /Schema.
const BOOK_SCHEMA =
{
	title: 'Book', type: 'object', required: [],
	properties:
	{
		IDBook: { type: 'integer' },
		GUIDBook: { type: 'string' },
		Title: { type: 'string', title: 'Title' },
		Genre: { type: 'string' },
	},
	MeadowSchema:
	{
		Scope: 'Book', DefaultIdentifier: 'IDBook',
		Schema:
		[
			{ Column: 'IDBook', Type: 'AutoIdentity' },
			{ Column: 'GUIDBook', Type: 'AutoGUID' },
			{ Column: 'Title', Type: 'String' },
			{ Column: 'Genre', Type: 'String' },
		],
	},
};

/**
 * A record set configuration shaped like the one retold-application-foundation-client builds from an
 * Entities descriptor that gives Columns.
 * @param {Record<string, any>} [pOverrides]
 * @return {Record<string, any>}
 */
function buildRecordSetConfiguration(pOverrides)
{
	return Object.assign(
		{
			RecordSet: 'Book',
			RecordSetType: 'MeadowEndpoint',
			RecordSetMeadowEntity: 'Book',
			RecordSetURLPrefix: '/1.0/',
			RecordSetSchema: BOOK_SCHEMA,
			RecordSetListColumns:
			[
				{ Key: 'Title', DisplayName: 'Title' },
				{ Key: 'Genre' },
			],
		}, pOverrides || {});
}

/** @return {Array<Record<string, any>>} */
function buildRecords()
{
	return [
		{ IDBook: 1, GUIDBook: 'book-1', Title: 'A Book', Genre: 'Fiction' },
		{ IDBook: 2, GUIDBook: 'book-2', Title: 'Another Book', Genre: 'History' },
	];
}

/**
 * Boot a record set app from pSettings (the way apps load record sets and manifests), stub the Book
 * provider's record fetches, then hand the pict instance to the (async) test body.
 * @param {Record<string, any>} pSettings - DefaultRecordSetConfigurations, and Manifests when needed.
 * @param {(pPict: any) => Promise<void>} fReady - The test body.
 * @param {(pError?: Error) => void} fDone - Mocha completion callback.
 */
function buildHarness(pSettings, fReady, fDone)
{
	let _Pict = new libPict(Object.assign({ Product: 'ColumnIsolationTest' }, pSettings));
	_Pict.LogNoisiness = 0;
	let _Application = new DoNothingApplication(_Pict, {});
	_Application.testDone = () =>
	{
		const tmpProvider = _Pict.providers['RSP-Provider-Book'];
		sinon.stub(tmpProvider, 'getRecords').callsFake(async () => ({ Records: buildRecords(), Facets: {} }));
		sinon.stub(tmpProvider, 'getDecoratedRecords').callsFake(async () => ({ Records: buildRecords(), Facets: {} }));
		sinon.stub(tmpProvider, 'getRecordSetCount').callsFake(async () => ({ Count: 2 }));
		Promise.resolve()
			.then(() => fReady(_Pict))
			.then(() => fDone(), fDone);
	};
	_Application.initialize();
}

/**
 * Navigate to a list route and resolve once the list view's render callback fires.
 * @param {any} pPict - The pict instance.
 * @param {string} pRoute - The list route, e.g. /PSRS/Book/List.
 * @return {Promise<void>}
 */
function paintListRoute(pPict, pRoute)
{
	const tmpListView = pPict.views['RSP-RecordSet-List'];
	return new Promise((fResolve, fReject) =>
	{
		const tmpRenderAsync = sinon.stub(tmpListView, 'renderAsync').callsFake((...pArguments) =>
		{
			const tmpCallbackIndex = pArguments.findIndex((pArgument) => (typeof pArgument === 'function'));
			const fRendered = pArguments[tmpCallbackIndex];
			pArguments[tmpCallbackIndex] = (pError) =>
			{
				fRendered(pError);
				return pError ? fReject(pError) : fResolve();
			};
			return tmpRenderAsync.wrappedMethod.apply(tmpListView, pArguments);
		});
		pPict.providers.RecordSetRouter.navigate(pRoute);
	});
}

/** @return {Array<string>} The text of each header cell in the painted list table. */
function headerTexts()
{
	return Array.from(document.querySelectorAll('#PRSP_List_Table th')).map((pHeader) => pHeader.textContent.trim());
}

suite
(
	'PictSectionRecordSet List Column Isolation',
	() =>
	{
		setup(() =>
		{
			libBrowserEnv({ url: 'http://localhost/' });
			document.body.innerHTML = '<div id="PRSP_Container"></div>';
		});

		teardown(() =>
		{
			sinon.restore();
		});

		test(
			'a list paint leaves the configured columns untouched, so the configuration and the list data serialize',
			(fDone) =>
			{
				buildHarness({ DefaultRecordSetConfigurations: [ buildRecordSetConfiguration() ] }, async (pPict) =>
				{
					const tmpListView = pPict.views['RSP-RecordSet-List'];
					const tmpConfiguration = pPict.PictSectionRecordSet.recordSetProviderConfigurations.Book;
					const tmpAppColumns = pPict.settings.DefaultRecordSetConfigurations[0].RecordSetListColumns;
					const tmpColumnsBefore = JSON.parse(JSON.stringify(tmpAppColumns));

					await paintListRoute(pPict, '/PSRS/Book/List');

					// The paint ran: its cells carry the defaults and the sort-state slots, and the headers render.
					const tmpCells = tmpListView._lastRecordListData.TableCells;
					Expect(tmpCells.map((pCell) => pCell.Key)).to.deep.equal([ 'Title', 'Genre' ]);
					Expect(tmpCells[1].DisplayName).to.equal('Genre', 'A column without a DisplayName falls back to its Key.');
					Expect(tmpCells[1].ManifestHash).to.equal('Default');
					Expect(tmpCells[1].PictDashboard).to.deep.equal({ ValueTemplate: '{~ProcessCell:Record.Data.Key~}' });
					Expect(tmpCells[0].PlainSlot[0]).to.equal(tmpCells[0], 'The header slot holds the cell itself.');
					Expect(headerTexts()).to.include.members([ 'Title', 'Genre' ]);

					// The configuration, the app's settings and the list data (which the list logs) all serialize.
					Expect(() => JSON.stringify(tmpConfiguration)).to.not.throw();
					Expect(() => JSON.stringify(pPict.settings.DefaultRecordSetConfigurations)).to.not.throw();
					Expect(() => JSON.stringify(tmpListView._lastRecordListData)).to.not.throw();

					// None of the paint's defaults or render state reached the column objects the app supplied.
					Expect(tmpCells[0]).to.not.equal(tmpAppColumns[0], 'Cells must be copies of the configured columns.');
					Expect(tmpAppColumns).to.deep.equal(tmpColumnsBefore, 'The configured columns must be unchanged by the paint.');
					Expect(tmpConfiguration.RecordSetListColumns).to.deep.equal(tmpColumnsBefore);
				}, fDone);
			});

		test(
			'renderListFromManifest also fills in copies, including a configured PictDashboard',
			(fDone) =>
			{
				const tmpRecordSetConfiguration = buildRecordSetConfiguration(
					{
						RecordSetListManifestOnly: true,
						RecordSetListDefaultManifest: 'Book-NoTableCells',
						RecordSetListSortable: true,
						RecordSetListColumns:
						[
							{ Key: 'Title', PictDashboard: {} },
							{ Key: 'Genre', DisplayName: 'Genre' },
						],
					});
				buildHarness({ DefaultRecordSetConfigurations: [ tmpRecordSetConfiguration ] }, async (pPict) =>
				{
					const tmpListView = pPict.views['RSP-RecordSet-List'];
					const tmpConfiguration = pPict.PictSectionRecordSet.recordSetProviderConfigurations.Book;
					const tmpColumnsBefore = JSON.parse(JSON.stringify(tmpConfiguration.RecordSetListColumns));
					// A manifest without TableCells: renderList delegates to renderListFromManifest, which
					// then falls back to the configured columns.
					pPict.PictSectionRecordSet.manifestDefinitions['Book-NoTableCells'] = { Scope: 'Book-NoTableCells', Descriptors: {} };
					const tmpRenderListFromManifest = sinon.spy(tmpListView, 'renderListFromManifest');

					await paintListRoute(pPict, '/PSRS/Book/List');
					Expect(tmpRenderListFromManifest.callCount).to.equal(1, 'The list should have painted through renderListFromManifest.');

					const tmpCells = tmpListView._lastRecordListData.TableCells;
					Expect(tmpCells.map((pCell) => pCell.Key)).to.deep.equal([ 'Title', 'Genre' ]);
					Expect(tmpCells[0].DisplayName).to.equal('Title');
					Expect(tmpCells[0].PictDashboard).to.deep.equal({ ValueTemplate: '{~ProcessCell:Record.Data.Key~}' });
					Expect(tmpCells[0].SortableSlot[0]).to.equal(tmpCells[0], 'A sortable header slot holds the cell itself.');
					Expect(document.querySelectorAll('#PRSP_List_Table th[onclick*="sortByColumn"]').length).to.equal(2, 'Both headers should render as sortable.');

					Expect(() => JSON.stringify(tmpConfiguration)).to.not.throw();
					Expect(() => JSON.stringify(tmpListView._lastRecordListData)).to.not.throw();
					Expect(tmpConfiguration.RecordSetListColumns).to.deep.equal(tmpColumnsBefore, 'The configured columns, nested PictDashboard included, must be unchanged.');
					Expect(tmpConfiguration.RecordSetListColumns[0].PictDashboard).to.not.equal(tmpCells[0].PictDashboard);
				}, fDone);
			});

		test(
			'a list over a registered manifest leaves the app\'s manifests untouched and serializable',
			(fDone) =>
			{
				const tmpSettings =
				{
					DefaultRecordSetConfigurations:
					[
						buildRecordSetConfiguration({ RecordSetListManifestOnly: true, RecordSetListDefaultManifest: 'Book-List', RecordSetListSortable: true }),
					],
					Manifests:
					{
						'Book-List':
						{
							Scope: 'Book-List',
							Descriptors:
							{
								Title: { Hash: 'Title', Name: 'Title', PictDashboard: {} },
								Genre: { Hash: 'Genre', Name: 'Genre', PictDashboard: {} },
							},
						},
					},
				};
				buildHarness(tmpSettings, async (pPict) =>
				{
					const tmpListView = pPict.views['RSP-RecordSet-List'];
					const tmpManifest = pPict.settings.Manifests['Book-List'];
					const tmpManifestCellsBefore = JSON.parse(JSON.stringify(tmpManifest.TableCells));
					const tmpRenderListFromManifest = sinon.spy(tmpListView, 'renderListFromManifest');

					await paintListRoute(pPict, '/PSRS/Book/List');
					Expect(tmpRenderListFromManifest.callCount).to.equal(1);
					Expect(tmpRenderListFromManifest.firstCall.args[0]).to.equal(tmpManifest, 'The list should paint from the app\'s own manifest entry.');

					const tmpCells = tmpListView._lastRecordListData.TableCells;
					Expect(tmpCells.map((pCell) => pCell.Key)).to.deep.equal([ 'Title', 'Genre' ]);
					Expect(tmpCells[0]).to.not.equal(tmpManifest.TableCells[0], 'Cells must be copies of the manifest\'s cells.');
					Expect(tmpCells[0].SortableSlot[0]).to.equal(tmpCells[0]);
					Expect(document.querySelectorAll('#PRSP_List_Table th[onclick*="sortByColumn"]').length).to.equal(2, 'Both headers should render as sortable.');

					Expect(() => JSON.stringify(pPict.settings.Manifests)).to.not.throw();
					Expect(() => JSON.stringify(tmpListView._lastRecordListData)).to.not.throw();
					Expect(tmpManifest.TableCells).to.deep.equal(tmpManifestCellsBefore, 'The manifest\'s cells must be unchanged by the paint.');
				}, fDone);
			});
	}
);
