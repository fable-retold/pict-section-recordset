/**
 * The options that change what this module does. Each is off until an app asks for it, so an app that takes a new version
 * and asks for nothing works as it did before. The README lists them under "Options".
 */

/**
 * Whether an option is on. The record set's own configuration decides when it says anything, true or false; otherwise the
 * app's settings do.
 *
 * @param {any} pPict - The pict instance, for the app's settings.
 * @param {string} pOption - The option, e.g. 'RecordSetReadFreshRecord'.
 * @param {Record<string, any>|string} [pRecordSet] - The record set's configuration, or its name. Left out for an option that
 *   only the whole app can have.
 * @return {boolean}
 */
function isOptedIn(pPict, pOption, pRecordSet)
{
	const tmpConfiguration = (typeof pRecordSet === 'string') ? pPict.PictSectionRecordSet?.recordSetProviderConfigurations?.[pRecordSet] : pRecordSet;
	const tmpOwn = tmpConfiguration?.[pOption];
	const tmpValue = (tmpOwn === undefined) ? pPict.settings?.[pOption] : tmpOwn;
	return (tmpValue === true) || (tmpValue === 'true');
}

/**
 * Something a record says, for a place in a page's markup: as it is, or escaped for an app with RecordSetEscapeText, so that
 * it shows as it was typed.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pValue - The value.
 * @return {any}
 */
function recordText(pPict, pValue)
{
	if (!isOptedIn(pPict, 'RecordSetEscapeText'))
	{
		return pValue;
	}
	return String(pValue).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * A field of a record, for a template that writes it with {~D:~}: as recordText() gives it. That tag shows nothing for a value that
 * is missing, so a missing one stays missing.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pValue - The value.
 * @return {any}
 */
function recordFieldText(pPict, pValue)
{
	return ((pValue === undefined) || (pValue === null)) ? pValue : recordText(pPict, pValue);
}

/**
 * A value for the script of an attribute, between quotes, such as the ID in onclick="…toggleRow('…')": as it is, or for an app with
 * RecordSetEscapeText with \uXXXX for every character that could end the string. Escaping it as HTML does not help there, because the
 * browser undoes that before it runs the script. The script gets the value itself.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pValue - The value.
 * @return {any}
 */
function recordScriptText(pPict, pValue)
{
	if (!isOptedIn(pPict, 'RecordSetEscapeText') || (pValue === undefined) || (pValue === null))
	{
		return pValue;
	}
	return String(pValue).replace(/[^\w .:,-]/g, (pCharacter) => `\\u${ pCharacter.charCodeAt(0).toString(16).padStart(4, '0') }`);
}

/**
 * A value that is an argument in the script of an attribute, without quotes, such as the ID in onclick="…removeItem(5)": as it is, or
 * for an app with RecordSetEscapeText as a string, unless it is a number.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pValue - The value.
 * @return {any}
 */
function recordScriptArgument(pPict, pValue)
{
	if (!isOptedIn(pPict, 'RecordSetEscapeText') || (pValue === undefined) || (pValue === null) || (typeof pValue === 'number'))
	{
		return pValue;
	}
	return `'${ recordScriptText(pPict, pValue) }'`;
}

/**
 * A value in a filter that pict sends: as it is, or encoded for an app with RecordSetEscapeText. pict evaluates the templates in a
 * filter before it sends it, and an encoded value has none. The server decodes it.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pValue - The value.
 * @return {any}
 */
function recordFilterText(pPict, pValue)
{
	return isOptedIn(pPict, 'RecordSetEscapeText') ? encodeURIComponent(pValue) : pValue;
}

// A {[ that pict does not take for the start of an address, because of a character in it that shows nothing.
const _NO_ADDRESS = '{\u2060[';

/**
 * A template with {~[AppData.Title]~} for each {[AppData.Title]}, which stands for the template at that address.
 *
 * Inside of a tag it is a part of that tag and stays, as _NO_ADDRESS, which the tags of addRecordTextTags() read as {[ again. pict does not
 * see every tag, for example not after another "{" when it renders with a callback, and would evaluate the {[…]} there by itself.
 *
 * @param {string} pTemplate - The template.
 * @return {string}
 */
function addressTags(pTemplate)
{
	return pTemplate
		.replace(/\{~[\s\S]*?~\}|\{\[([\s\S]*?)\]\}/g, (pMatch, pAddress) => ((pAddress === undefined) ? pMatch : `{~[${ pAddress }]~}`))
		.replace(/\{\[(?=[\s\S]*\]\})/g, _NO_ADDRESS);
}

/**
 * A template of the app, for a place where no tag may write markup, such as an address: as it is, or for an app with
 * RecordSetEscapeText with RecordText: in front of every tag, so that each writes text.
 *
 * {[AppData.Title]}, which stands for the template at that address, becomes {~RecordText:[AppData.Title]~}. That tag treats the tags
 * in the template the same way.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pTemplate - The template, if there is one.
 * @return {any}
 */
function recordTextTemplate(pPict, pTemplate)
{
	return (isOptedIn(pPict, 'RecordSetEscapeText') && (typeof pTemplate === 'string'))
		? addressTags(pTemplate).replace(/\{~(?!RecordText:)/g, '{~RecordText:')
		: pTemplate;
}

/**
 * A script of the app that is a template, the same way with RecordScriptText:. What a tag in it writes can stand between quotes, or
 * without them when it is a number.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pTemplate - The template, if there is one.
 * @return {any}
 */
function recordScriptTemplate(pPict, pTemplate)
{
	return (isOptedIn(pPict, 'RecordSetEscapeText') && (typeof pTemplate === 'string'))
		? addressTags(textTemplate(pPict, pTemplate)).replace(/\{~(?!RecordScript(?:Text|Argument):)/g, '{~RecordScriptText:')
		: pTemplate;
}

/**
 * A value that is part of the ID of an element: as it is, or for an app with RecordSetEscapeText in letters, digits, "-" and "_" only.
 * Different values stay different, so the element can still be found by it.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pValue - The value.
 * @return {any}
 */
function recordElementID(pPict, pValue)
{
	if (!isOptedIn(pPict, 'RecordSetEscapeText'))
	{
		return pValue;
	}
	return String(pValue).replace(/[^A-Za-z0-9-]/g, (pCharacter) => `_${ pCharacter.charCodeAt(0).toString(16) }_`);
}

/**
 * A cell of a table on the association screens: what a template of the column makes of a record, or the column's field as text.
 *
 * An app with RecordSetEscapeText also gets a `Title`, for the title attribute of the cell. That is the text without the markup of
 * a template, which would end the attribute.
 *
 * @param {any} pPict - The pict instance.
 * @param {Record<string, any>} pColumn - The column, with a Key and maybe a Template.
 * @param {Record<string, any>} pRecord - The record.
 * @return {{ Value: any, Title?: any }}
 */
function recordCell(pPict, pColumn, pRecord)
{
	const tmpValue = pColumn.Template ? pPict.parseTemplate(pColumn.Template, pRecord) : recordFieldText(pPict, pRecord[pColumn.Key]);
	if (!isOptedIn(pPict, 'RecordSetEscapeText'))
	{
		return { Value: tmpValue };
	}
	return { Value: tmpValue, Title: pColumn.Template ? tmpValue.replace(/<[a-z/!?][^<>]*>/gi, '').replace(/"/g, '&quot;').trim() : tmpValue };
}

/**
 * The templates of a view. In an app with RecordSetEscapeText, some pieces of them have others in their place.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pTemplates - The templates.
 * @param {Array<Array<string>>} pPieces - Each piece, and the one in its place.
 * @return {any} Without the option, the templates as they are.
 */
function recordTemplates(pPict, pTemplates, pPieces)
{
	if (!isOptedIn(pPict, 'RecordSetEscapeText') || !Array.isArray(pTemplates))
	{
		return pTemplates;
	}
	return pTemplates.map((pTemplate) => ((typeof pTemplate?.Template === 'string')
		? Object.assign({}, pTemplate, { Template: pPieces.reduce((pText, [ pPiece, pInstead ]) => pText.split(pPiece).join(pInstead), pTemplate.Template) })
		: pTemplate));
}

/**
 * A template of the app, for a place that shows the whole of what it gives as text, such as a choice in a search box. There
 * {~RecordText:…~} would escape what a record says a second time, and an & would show as &amp;. So it counts as the tag inside it.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pTemplate - The template, if there is one.
 * @return {any}
 */
function textTemplate(pPict, pTemplate)
{
	return (isOptedIn(pPict, 'RecordSetEscapeText') && (typeof pTemplate === 'string')) ? pTemplate.replace(/\{~RecordText:/g, '{~') : pTemplate;
}

/**
 * A copy of a value with every text in it changed, also those in its objects and arrays.
 *
 * @param {any} pValue - The value.
 * @param {(pText: string) => any} fChange - Gives what a text becomes.
 * @return {any}
 */
function mapTexts(pValue, fChange)
{
	if (typeof pValue === 'string')
	{
		return fChange(pValue);
	}
	if (Array.isArray(pValue))
	{
		return pValue.map((pEntry) => mapTexts(pEntry, fChange));
	}
	return (pValue && (Object.getPrototypeOf(pValue) === Object.prototype))
		? Object.fromEntries(Object.entries(pValue).map(([ pKey, pEntry ]) => [ pKey, mapTexts(pEntry, fChange) ]))
		: pValue;
}

/**
 * A text from outside the app that ends up in places of every kind, such as the label or the hash of a filter in a link: without the
 * characters that mean something in markup, in a script or in a template.
 *
 * @param {any} pValue - The value, which can be an object or an array with such texts.
 * @return {any}
 */
function plainText(pValue)
{
	return mapTexts(pValue, (pText) => pText.replace(/[<>"'`&\\{}]|\p{Cc}/gu, ''));
}

/**
 * Add the tags that give what another tag writes, made safe for an app with RecordSetEscapeText:
 *  - {~RecordText:D:Record.Title~} is {~D:Record.Title~} as recordText() gives it;
 *  - {~RecordScriptText:D:Record.IDBook~} is {~D:Record.IDBook~} as recordScriptText() gives it;
 *  - {~RecordScriptArgument:D:Record.IDBook~} is {~D:Record.IDBook~} as recordScriptArgument() gives it. A tag writes a number as
 *    text, so this one looks at the text.
 *
 * With an address in brackets, {~RecordText:[AppData.Title]~}, it is the template at that address, with the tag in front of its tags.
 *
 * The README describes the first one, and says what the other two do. Those are for the templates of this module, which have them with the
 * option on. While it is off, a tag of the app's own that has one of those two names stays.
 *
 * @param {any} pPict - The pict instance.
 * @param {boolean} [pOnlyMissing] - Leave every tag alone that is there already. It can be the app's own.
 * @return {void}
 */
function addRecordTextTags(pPict, pOnlyMissing)
{
	const tmpTags =
	{
		RecordText: [ (pText) => recordText(pPict, pText), recordTextTemplate ],
		RecordScriptText: [ (pText) => recordScriptText(pPict, pText), recordScriptTemplate ],
		RecordScriptArgument: [ (pText) => ((String(Number(pText)) === String(pText)) ? pText : recordScriptArgument(pPict, pText)), recordScriptTemplate ],
	};
	for (const [ tmpTag, [ fWrite, fPrepare ] ] of Object.entries(tmpTags))
	{
		const tmpKeepOwn = pOnlyMissing || ((tmpTag !== 'RecordText') && !isOptedIn(pPict, 'RecordSetEscapeText'));
		if (tmpKeepOwn && Array.from(`{~${ tmpTag }:`).reduce((pLeaf, pCharacter) => pLeaf?.[pCharacter], pPict.MetaTemplate.ParseTree)?.PatternEnd)
		{
			continue;
		}
		// The template to evaluate for the tag, and what to do with the result.
		const fRead = (pHash, pData, pContextArray, pScope, pState) =>
		{
			if (!pHash.startsWith('['))
			{
				return [ `{~${ pHash.split(_NO_ADDRESS).join('{[') }~}`, fWrite ];
			}
			const tmpAddress = pHash.slice(1, -1).trim();
			let tmpNamed = tmpAddress ? pPict.resolveStateFromAddress(tmpAddress, pData, pContextArray, null, pScope, pState) : undefined;
			if (typeof tmpNamed !== 'string')
			{
				pPict.log.warn(`[PRSP] There is no template at the address in {[${ tmpAddress }]}.`);
				tmpNamed = '';
			}
			return [ fPrepare(pPict, tmpNamed), (pText) => pText ];
		};
		pPict.MetaTemplate.addPatternBoth(`{~${ tmpTag }:`, '~}', (pHash, pData, ...pRest) =>
		{
			const [ tmpTemplate, fFinish ] = fRead(pHash, pData, ...pRest);
			return fFinish(pPict.parseTemplate(tmpTemplate, pData, null, ...pRest));
		},
		(pHash, pData, fCallback, ...pRest) =>
		{
			const [ tmpTemplate, fFinish ] = fRead(pHash, pData, ...pRest);
			return pPict.parseTemplate(tmpTemplate, pData, (pError, pText) => fCallback(pError, fFinish(pText)), ...pRest);
		});
	}
}

/**
 * The error a write ends in, or null when it was done.
 *
 * Without a readable answer there is an error already. A refusal is an answer like any other, though, to the RestClient and in
 * part to pict's entity provider. With RecordSetRejectRefusedWrites, one of these counts as a refusal:
 *  - a status above 299, which is how meadow-endpoints refuses;
 *  - an `Error` in an answer that has no ID of the record, which is how it refuses with `SendErrorStatusCodes: false`.
 *
 * @param {any} pPict - The pict instance.
 * @param {Record<string, any>|string} pRecordSet - The configuration or the name of the record set the write is for.
 * @param {() => string} fGetIDField - Gives the name of the ID of what was written. Asked only when that matters.
 * @param {any} pError - The error, if there was one.
 * @param {any} pResponse - The HTTP response, if there was one and it is known.
 * @param {any} pBody - The answer, parsed.
 * @return {any} For a refusal, an Error with the API's reason as its message and the HTTP status in StatusCode.
 */
function getWriteFailure(pPict, pRecordSet, fGetIDField, pError, pResponse, pBody)
{
	if (!isOptedIn(pPict, 'RecordSetRejectRefusedWrites', pRecordSet))
	{
		return pError || null;
	}
	const tmpStatus = pResponse?.statusCode;
	const tmpIsRefusal = (tmpStatus > 299) || (!!pBody?.Error && !(fGetIDField() in pBody));
	// An error that comes with a readable answer was made from it, by pict or by a RestClient hook of the app's: that one stays.
	if (!tmpIsRefusal || (pError && pBody))
	{
		return pError || null;
	}
	// restify's own errors, for a route it does not have or a body it cannot read, give the reason in `message`.
	const tmpReason = [ pBody?.Error, pBody?.message ].find((pReason) => pReason && (typeof pReason === 'string'));
	/** @type {Error & { StatusCode?: number }} */
	const tmpRefusal = new Error(tmpReason || `the server answered HTTP ${ tmpStatus }`);
	tmpRefusal.StatusCode = (tmpStatus > 299) ? tmpStatus : pBody.StatusCode;
	return tmpRefusal;
}

module.exports = { isOptedIn, recordText, recordFieldText, recordScriptText, recordScriptArgument, recordFilterText, recordTextTemplate, recordScriptTemplate, recordElementID, recordCell, recordTemplates, textTemplate, mapTexts, plainText, addRecordTextTags, getWriteFailure };
