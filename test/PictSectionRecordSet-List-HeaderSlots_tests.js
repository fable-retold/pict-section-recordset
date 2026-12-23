/*
	A list that has been painted, and the configuration its columns come from, can be written as JSON.

	The list keeps the state of its headers on the cells it is given, which are the app's own RecordSetListColumns
	objects or the cells of a registered manifest: among it a slot the header is drawn from, which holds the cell
	itself. Whatever wrote one of these as JSON afterwards threw "Converting circular structure to JSON": the record
	page, which stayed blank once its list had been shown, and the log calls of both (fable-log writes what it is
	handed as JSON).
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
	'PictSectionRecordSet List Header Slots',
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

		const MANIFESTS =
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
		};
		const LISTS =
		{
			'columns given as objects': { RecordSet: {}, Settings: {}, Sortable: false },
			'columns given as objects, sortable': { RecordSet: { RecordSetListSortable: true }, Settings: {}, Sortable: true },
			'a registered manifest': { RecordSet: { RecordSetListManifestOnly: true, RecordSetListDefaultManifest: 'Book-List', RecordSetListSortable: true }, Settings: { Manifests: MANIFESTS }, Sortable: true },
		};
		for (const [ tmpName, tmpList ] of Object.entries(LISTS))
		{
			test(
				`${ tmpName }: the headers are drawn from the cells themselves, and everything can be written as JSON`,
				(fDone) =>
				{
					// Settings of its own: a paint writes into the columns and manifests.
					const tmpSettings = Object.assign({ DefaultRecordSetConfigurations: [ buildRecordSetConfiguration(tmpList.RecordSet) ] }, JSON.parse(JSON.stringify(tmpList.Settings)));
					buildHarness(tmpSettings, async (pPict) =>
					{
						const tmpListView = pPict.views['RSP-RecordSet-List'];
						await paintListRoute(pPict, '/PSRS/Book/List');
						Expect(headerTexts()).to.include.members([ 'Title', 'Genre' ]);
						Expect(document.querySelectorAll('#PRSP_List_Table th[onclick*="sortByColumn"]').length).to.equal(tmpList.Sortable ? 2 : 0);

						const tmpCells = tmpListView._lastRecordListData.TableCells;
						Expect(tmpCells.map((pCell) => pCell.Key)).to.deep.equal([ 'Title', 'Genre' ]);
						for (const tmpCell of tmpCells)
						{
							Expect(tmpCell[tmpList.Sortable ? 'SortableSlot' : 'PlainSlot'][0]).to.equal(tmpCell, 'The filled slot holds the cell itself.');
							Expect(tmpCell[tmpList.Sortable ? 'PlainSlot' : 'SortableSlot']).to.have.length(0);
						}

						const tmpWritten = JSON.parse(JSON.stringify(tmpListView._lastRecordListData));
						Expect(tmpWritten.TableCells.map((pCell) => pCell.DisplayName)).to.deep.equal([ 'Title', 'Genre' ]);
						Expect(tmpWritten.TableCells[0]).to.deep.include({ SortableSlot: [], PlainSlot: [] });
						Expect(() => JSON.stringify(pPict.PictSectionRecordSet.recordSetProviderConfigurations.Book)).to.not.throw();
						Expect(() => JSON.stringify(pPict.settings)).to.not.throw();

						// An app may have got around the fault with a toJSON of its own.
						tmpCells[0].SortableSlot.toJSON = () => 'ours';
						Expect(JSON.parse(JSON.stringify(tmpCells[0])).SortableSlot).to.equal('ours');
					}, fDone);
				});
		}
	}
);
