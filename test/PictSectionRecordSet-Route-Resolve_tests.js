/*
	RecordSetSkipRouteResolveOnAdd: adding the List and Dashboard routes does not run the address the app was opened at.

	An app with a sign-in opens at a link such as #/PSRS/Book/List while nobody is signed in. When adding the
	routes runs that address, the list fetches (and gets a 401), and the router then holds the address as open:
	navigating to it after the sign-in does nothing, and the workspace stays empty. An app that opens its address
	itself can set the option. Without it the address runs, also when the router was asked to wait: apps rely on it.

	These tests boot the module on the real pict-router and navigo, with a stand-in REST API that answers 401
	until someone signs in.
*/

const libBrowserEnv = require('browser-env');

const libPictRouter = require('pict-router');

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
		const tmpResult = super.onAfterInitialize();
		this._testDone();
		return tmpResult;
	}
}

const BOOK_SCHEMA =
{
	title: 'Book', type: 'object', required: [],
	properties:
	{
		IDBook: { type: 'integer' },
		GUIDBook: { type: 'string' },
		Title: { type: 'string', title: 'Title' },
	},
	MeadowSchema:
	{
		Scope: 'Book', DefaultIdentifier: 'IDBook',
		Schema:
		[
			{ Column: 'IDBook', Type: 'AutoIdentity' },
			{ Column: 'GUIDBook', Type: 'AutoGUID' },
			{ Column: 'Title', Type: 'String' },
		],
	},
};

/**
 * Boot a record set app at an address, signed out, then hand over to the (async) test body.
 * @param {string} pAddress - The address the browser is opened at, e.g. #/PSRS/Book/List.
 * @param {{ RouterOptions?: Record<string, any>, Settings?: Record<string, any> }} pHow - The app's router provider options and settings.
 * @param {(pPict: any, pServer: { SignedIn: boolean, Requests: Array<string> }) => Promise<void>} fReady - The test body.
 * @param {(pError?: Error) => void} fDone - Mocha completion callback.
 */
function buildHarness(pAddress, pHow, fReady, fDone)
{
	// Opened there, as a browser opens a link. Setting location.hash instead fires a popstate, which the router answers.
	libBrowserEnv({ url: `http://localhost/${ pAddress }` });
	document.body.innerHTML = '<div id="PRSP_Container"></div>';

	const tmpServer = { SignedIn: false, Requests: [] };
	const _Pict = new libPict(Object.assign(
		{
			Product: 'RouteResolveTest',
			DefaultRecordSetConfigurations:
			[
				{ RecordSet: 'Book', RecordSetType: 'MeadowEndpoint', RecordSetMeadowEntity: 'Book', RecordSetURLPrefix: '/1.0/', RecordSetSchema: BOOK_SCHEMA },
			],
		}, pHow.Settings || {}));
	_Pict.LogNoisiness = 0;
	// Every provider's RestClient, whichever instance it holds, before the routes (and any early fetch) are added.
	sinon.stub(Object.getPrototypeOf(_Pict.EntityProvider.restClient), 'getJSON').callsFake((pRequest, fCallback) =>
	{
		const tmpURL = (typeof pRequest === 'string') ? pRequest : pRequest.url;
		const tmpSignedIn = tmpServer.SignedIn;
		tmpServer.Requests.push(tmpURL);
		setTimeout(() =>
		{
			if (!tmpSignedIn)
			{
				return fCallback(null, { statusCode: 401 }, { Error: 'You must be signed in.', StatusCode: 401 });
			}
			if (/\/Count(\/|\?|$)/.test(tmpURL))
			{
				return fCallback(null, { statusCode: 200 }, { Count: 1 });
			}
			return fCallback(null, { statusCode: 200 }, [ { IDBook: 1, GUIDBook: 'book-1', Title: 'A Book' } ]);
		}, 0);
	});
	_Pict.addProvider('PictRouter', pHow.RouterOptions || {}, libPictRouter);
	const _Application = new DoNothingApplication(_Pict, {});
	_Pict.PictApplication = _Application;
	_Application.testDone = () =>
	{
		Promise.resolve()
			.then(() => fReady(_Pict, tmpServer))
			.then(() => fDone(), fDone);
	};
	_Application.initialize();
}

/**
 * Wait until fCheck passes, or give up.
 * @param {() => boolean} fCheck
 * @param {number} [pMilliseconds] - How long to keep looking.
 * @return {Promise<boolean>} What fCheck last said.
 */
async function eventually(fCheck, pMilliseconds)
{
	const tmpStop = Date.now() + (pMilliseconds || 1000);
	while (!fCheck() && (Date.now() < tmpStop))
	{
		await new Promise((fResolve) => setTimeout(fResolve, 5));
	}
	return fCheck();
}

/** @return {string} The text the module has painted into the workspace. */
function workspaceText()
{
	return document.querySelector('#PRSP_Container').textContent;
}

suite
(
	'PictSectionRecordSet Route Resolve',
	() =>
	{
		teardown(() =>
		{
			sinon.restore();
		});

		const ADDRESSES = { List: '#/PSRS/Book/List', Dashboard: '#/PSRS/Book/Dashboard' };
		const WAYS_TO_WAIT =
		{
			'the router\'s SkipRouteResolveOnAdd option': { RouterOptions: { SkipRouteResolveOnAdd: true } },
			'the RouterSkipRouteResolveOnAdd setting': { RouterOptions: {}, Settings: { RouterSkipRouteResolveOnAdd: true } },
		};

		for (const [ tmpScreen, tmpAddress ] of Object.entries(ADDRESSES))
		{
			for (const [ tmpWay, tmpHow ] of Object.entries(WAYS_TO_WAIT))
			{
				test(
					`${tmpScreen}: with RecordSetSkipRouteResolveOnAdd and ${tmpWay}, the address waits for the sign-in and then paints`,
					(fDone) =>
					{
						const tmpSettings = Object.assign({ RecordSetSkipRouteResolveOnAdd: true }, tmpHow.Settings || {});
						buildHarness(tmpAddress, { RouterOptions: tmpHow.RouterOptions, Settings: tmpSettings }, async (pPict, pServer) =>
						{
							// Signed out: adding the routes ran nothing.
							await new Promise((fResolve) => setTimeout(fResolve, 25));
							Expect(pServer.Requests).to.deep.equal([], 'Nothing may be fetched before the sign-in.');

							// Signing in, the way an app does it: the session exists, then the router goes where the address says.
							pServer.SignedIn = true;
							Expect(pPict.providers.PictRouter.navigateCurrent()).to.equal(true);
							Expect(await eventually(() => /A Book/.test(workspaceText())), `The ${tmpScreen} should paint after the sign-in; the workspace reads [${workspaceText().trim()}].`).to.equal(true);
						}, fDone);
					});

				test(
					`${tmpScreen}: with ${tmpWay} alone, adding the routes runs the address the app was opened at`,
					(fDone) =>
					{
						buildHarness(tmpAddress, tmpHow, async (pPict, pServer) =>
						{
							Expect(await eventually(() => pServer.Requests.length > 0), 'The address should run as the routes are added.').to.equal(true);
						}, fDone);
					});
			}

			test(
				`${tmpScreen}: with nothing set, adding the routes runs the address the app was opened at`,
				(fDone) =>
				{
					buildHarness(tmpAddress, {}, async (pPict, pServer) =>
					{
						Expect(await eventually(() => pServer.Requests.length > 0), 'The address should run as the routes are added.').to.equal(true);
					}, fDone);
				});
		}
	}
);
