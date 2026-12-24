/**
 * The options that change what this module does. Each is off until an app asks for it, so an app that takes a new version
 * and asks for nothing works as it did before. The README lists them under "Options".
 *
 * What comes with a link is the exception. Anybody can make a link to a page of an app, so nothing in it is markup, a script or
 * a template in any app: see lookAlike() and what follows it.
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
 * A text for a string in a script: with \uXXXX for every character that could end the string.
 *
 * @param {any} pValue - The value.
 * @return {string}
 */
function scriptText(pValue)
{
	return String(pValue).replace(/[^\w .:,-]/g, (pCharacter) => `\\u${ pCharacter.charCodeAt(0).toString(16).padStart(4, '0') }`);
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
	return scriptText(pValue);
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
		? addressTags(pTemplate).replace(/\{~(?!RecordText:|PRSP-(?:Text|Attribute):)/g, '{~RecordText:')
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
		? addressTags(textTemplate(pPict, pTemplate)).replace(/\{~(?!(?:RecordScript(?:Text|Argument)|PRSP-ScriptArgument):)/g, '{~RecordScriptText:')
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
 * The templates of a view, with the text of each changed. An entry without a text stays as it is: pict-view writes that one into the log.
 *
 * @param {any} pTemplates - The templates.
 * @param {(pText: string, pHash: string) => string} fChange - Gives what the text of a template becomes.
 * @return {any}
 */
function mapTemplates(pTemplates, fChange)
{
	if (!Array.isArray(pTemplates))
	{
		return pTemplates;
	}
	return pTemplates.map((pTemplate) => ((typeof pTemplate?.Template === 'string')
		? Object.assign({}, pTemplate, { Template: fChange(pTemplate.Template, pTemplate.Hash) })
		: pTemplate));
}

/**
 * A text with others in the place of some pieces of it.
 *
 * @param {string} pText - The text.
 * @param {Array<Array<string>>} pPieces - Each piece, and the one in its place.
 * @return {string}
 */
function replacePieces(pText, pPieces)
{
	return pPieces.reduce((pChanged, [ pPiece, pInstead ]) => pChanged.split(pPiece).join(pInstead), pText);
}

/**
 * The templates of a view in an app with RecordSetEscapeText: with others in the place of some pieces of them.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pTemplates - The templates.
 * @param {Array<Array<string>>} pPieces - Each piece, and the one in its place.
 * @return {any} Without the option, the templates as they are.
 */
function recordTemplates(pPict, pTemplates, pPieces)
{
	return isOptedIn(pPict, 'RecordSetEscapeText') ? mapTemplates(pTemplates, (pText) => replacePieces(pText, pPieces)) : pTemplates;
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
	return (isOptedIn(pPict, 'RecordSetEscapeText') && (typeof pTemplate === 'string')) ? pTemplate.replace(/\{~(RecordText|PRSP-Text):/g, '{~') : pTemplate;
}

/**
 * A copy of a value with every text in it changed, also those in its objects and arrays.
 *
 * @param {any} pValue - The value.
 * @param {(pText: string) => any} fChange - Gives what a text becomes.
 * @param {(pName: string) => string} [fChangeName] - Gives what the name of a field becomes. Left out, the names stay.
 * @param {Map<any, any>} [pCopies] - The copies made so far. The app's code can put an object into a filter that has itself in it.
 * @return {any}
 */
function mapTexts(pValue, fChange, fChangeName = (pName) => pName, pCopies = new Map())
{
	if (typeof pValue === 'string')
	{
		return fChange(pValue);
	}
	const tmpIsList = Array.isArray(pValue);
	if (!tmpIsList && (!pValue || (Object.getPrototypeOf(pValue) !== Object.prototype)))
	{
		return pValue;
	}
	if (!pCopies.has(pValue))
	{
		const tmpCopy = tmpIsList ? new Array(pValue.length) : {};
		pCopies.set(pValue, tmpCopy);
		if (tmpIsList)
		{
			pValue.forEach((pEntry, pIndex) => { tmpCopy[pIndex] = mapTexts(pEntry, fChange, fChangeName, pCopies); });
			return tmpCopy;
		}
		for (const [ tmpName, tmpEntry ] of Object.entries(pValue))
		{
			// Written as "tmpCopy[...] =", a field with the name "__proto__" would change the copy itself.
			Object.defineProperty(tmpCopy, fChangeName(tmpName),
				{ value: mapTexts(tmpEntry, fChange, fChangeName, pCopies), configurable: true, enumerable: true, writable: true });
		}
	}
	return pCopies.get(pValue);
}

/**
 * A character of ASCII as another one that looks like it, and means nothing in markup, in a script or in a template.
 *
 * @param {string} pCharacter - The character.
 * @return {string}
 */
function lookAlike(pCharacter)
{
	return String.fromCharCode(pCharacter.charCodeAt(0) + 0xFEE0);
}

/**
 * A text from outside the app that ends up in places of every kind, such as the hash of a filter in a link: without the characters
 * that mean something in markup, in a script or in a template.
 *
 * @param {any} pValue - The value, which can be an object or an array with such texts.
 * @return {any}
 */
function plainText(pValue)
{
	const fPlain = (pText) => pText.replace(/[<>"'`&\\{}]|\p{Cc}/gu, '');
	return mapTexts(pValue, fPlain, fPlain);
}

/**
 * The same for a text that a person reads, such as the label of a filter in a link. It has a look-alike in the place of each of those
 * characters, so that it says the same. An & with a space after it can stay.
 *
 * @param {any} pValue - The value, which can be an object or an array with such texts.
 * @return {any}
 */
function plainLabel(pValue)
{
	const fPlain = (pText) => pText.replace(/\p{Cc}/gu, ' ').replace(/'/g, '\u2019').replace(/"/g, '\u201D').replace(/[<>`\\{}]|&(?! )/g, lookAlike);
	return mapTexts(pValue, fPlain, fPlain);
}

/**
 * Something that an address says, for a place in a page's markup: as text. This one does not wait for an option, because an address can
 * come from anybody. Without RecordSetEscapeText an & stays as it is: it makes no markup by itself, and the page shows it as before.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pValue - The value.
 * @return {any}
 */
function linkText(pPict, pValue)
{
	return (isOptedIn(pPict, 'RecordSetEscapeText') || !/[<>"']/.test(pValue))
		? recordFieldText(pPict, pValue)
		: attributeText(pValue);
}

/**
 * Stands behind a look-alike that can be turned back. It is the last of the characters that pick a variant of the one before them: no text has it,
 * and no browser shows it.
 */
const _LOOK_ALIKE_MARK = '\u{E01EF}';

/**
 * A look-alike that can be turned back.
 *
 * @param {string} pCharacter - The character of ASCII.
 * @return {string}
 */
function markedLookAlike(pCharacter)
{
	return lookAlike(pCharacter) + _LOOK_ALIKE_MARK;
}

/**
 * A date, a number or a yes or no that a link brings. An app's own view can write such a value into its page as it is. So all punctuation of ASCII
 * but . , : + - / and _ becomes a look-alike, and so does a : without a digit in front of it, as in "javascript:".
 *
 * @param {string} pText - The text.
 * @return {string}
 */
function plainNumber(pText)
{
	return pText.replace(/[!-*;-@[-^`{-~]/g, markedLookAlike).replace(/(^|\D):+/g, (pColons) => pColons.replace(/:/g, markedLookAlike));
}

/**
 * A pattern for a text that also finds it with other characters between its own. A box leaves out line breaks, and an address skips more.
 *
 * @param {string} pText - The text, with letters and punctuation that means nothing in a pattern.
 * @param {string} pSkipped - The characters that can be between, as a class of a pattern.
 * @return {string}
 */
function patternWith(pText, pSkipped)
{
	return Array.from(pText).join(`${ pSkipped }*`);
}

/**
 * The characters outside of ASCII that no tag and no template begins with, for a class in a pattern. That is all of them from U+00A0 on but the
 * look-alikes and the first half of a mark: a link can bring those itself, and originalText() takes them out.
 */
const _OTHER_CHARACTERS = '\\u00A0-\\uDB3F\\uDB41-\\uFF00\\uFF5F-\\uFFFF';

/**
 * The < of a tag, the { of a template and the & of a character reference, which can stand for both. A page reads &lt; and the like without their ;
 * too. At the end of a text < and { count as well, because another text can follow it. A < before a digit, a space or most of the punctuation
 * begins nothing, and neither does the { of an object in JSON, or one of the two before a character outside of ASCII.
 */
const _BEGINNINGS = new RegExp([
	`<(?![\\d "#$%&'()*+,.:;<=>@[\\\\\\]^_\`{|}~${ _OTHER_CHARACTERS }-])`,
	`\\{(?![\\r\\n]*[\\w\\t "'}${ _OTHER_CHARACTERS }])`,
	`&(?=[\\0-\\x1f]*(?:#|[a-zA-Z][\\0-\\x1f]*[a-zA-Z0-9][a-zA-Z0-9\\0-\\x1f]*;|${ [ 'lt', 'LT', 'gt', 'GT', 'amp', 'AMP', 'quot', 'QUOT' ].map((pName) => patternWith(pName, '[\\0-\\x1f]')).join('|') }))`,
].join('|'), 'g');

/**
 * The beginning of an address that is a script. A browser skips spaces in front of it, and line breaks and tabs anywhere. A box can take off other
 * spaces in front of it, too, and a page makes one of &nbsp.
 */
const _SCRIPT_ADDRESS = new RegExp(`^(?:[\\0-\\x20\\s]|${ patternWith('&nbsp', '[\\0-\\x1f]') })*${ patternWith('javascript:', '[\\0-\\x20]') }`, 'i');

/**
 * What a filter in a link looks for. It can be any text, so it stays as it is, except where it could be more than text: the < of a tag, the { of
 * a template, the & of a character reference, the : of a "javascript:" that it begins with and, in a text with a link in Markdown, every [ become
 * a look-alike.
 *
 * So the text can go anywhere in the page from here: into another filter, into an input that writes HTML, into a template or code of the app's own.
 * It can come back from a box there, too, where a page shows a character reference as its character. originalText() gives it as it was, for a
 * request and for an address.
 *
 * It can be an object, too, or one in JSON. The name of a field in it is a name, and an input for objects can write that into its scripts. So in one,
 * everything that means something there becomes a look-alike, and a JSON text in which something would have to change is no longer JSON.
 *
 * @param {string} pText - The text.
 * @param {boolean} [pIsName] - Whether it is the name of a field.
 * @return {string}
 */
function linkedText(pText, pIsName = false)
{
	if (pIsName)
	{
		return pText.replace(/[!-*;-@[-^`{-~]/g, markedLookAlike);
	}
	let tmpText = pText.replace(_BEGINNINGS, markedLookAlike).replace(_SCRIPT_ADDRESS, (pAddress) => pAddress.replace(':', markedLookAlike));
	// "[a](b)", or "[a]: b" for an "[a]" elsewhere in the text. A box leaves out line breaks, and a page characters with the number 0.
	if (/\][\0\r\n]*[(:]/.test(tmpText))
	{
		tmpText = tmpText.replace(/\[/g, markedLookAlike);
	}
	return isPlainJSON(tmpText) ? tmpText : tmpText.replace(/[[{"]/, markedLookAlike);
}

/**
 * Whether nothing in a text would have to change if the page read it as JSON. A text that is no JSON is only a text. But it can be JSON once it has
 * been in a box, which leaves out line breaks, or in the text of a page, which leaves out characters with the number 0 and makes a space of &nbsp.
 * An input takes off the spaces around it, also those that JSON does not know.
 *
 * @param {string} pText - The text.
 * @return {boolean}
 */
function isPlainJSON(pText)
{
	const tmpText = pText.replace(/[\0\r\n]/g, '');
	try
	{
		JSON.parse(tmpText.replace(/&nbsp/g, ' ').trim());
	}
	catch
	{
		return true;
	}
	// Each name and each text counts, also those that the value does not have because a later field has the same name.
	return (tmpText.match(/"[^"\\]*(?:\\.[^"\\]*)*"(?:\s*:)?/g) || []).every((pString) =>
	{
		const tmpString = JSON.parse(pString.slice(0, pString.lastIndexOf('"') + 1));
		return linkedText(tmpString, pString.endsWith(':')) === tmpString;
	});
}

/**
 * A text from linkedText() as it was. Any other text stays as it is.
 *
 * @param {any} pText - The text.
 * @return {any}
 */
function originalText(pText)
{
	return (typeof pText === 'string')
		? pText.replace(/([\uFF01-\uFF5E]?)\u{E01EF}/gu, (pMatch, pLookAlike) => pLookAlike && String.fromCharCode(pLookAlike.charCodeAt(0) - 0xFEE0))
		: pText;
}

/**
 * The same for a request. pict evaluates the templates in a filter before it asks the server, so the { of a template goes out encoded. The
 * server reads it as the { it is.
 *
 * @param {any} pText - The text.
 * @return {any}
 */
function requestText(pText)
{
	return (typeof pText === 'string') ? originalText(pText.split(markedLookAlike('{')).join('%7B')) : pText;
}

/**
 * A text for the quotes of an attribute, where a quote in it would end the attribute. An & stays: the text can be escaped already.
 *
 * @param {any} pText - The text.
 * @return {string}
 */
function attributeText(pText)
{
	return String(pText).replace(/[<>"']/g, (pCharacter) => `&#${ pCharacter.charCodeAt(0) };`);
}

/**
 * Whether pict reads a tag at a place of a template. It follows the names of all tags, also of those that the app has added, letter by letter.
 *
 * @param {any} pPict - The pict instance.
 * @param {string} pTemplate - The template.
 * @param {number} pIndex - The place.
 * @return {boolean}
 */
function isTag(pPict, pTemplate, pIndex)
{
	let tmpLeaf = pPict.MetaTemplate.ParseTree;
	for (let i = pIndex; pTemplate[i] in tmpLeaf; i++)
	{
		tmpLeaf = tmpLeaf[pTemplate[i]];
	}
	return 'PatternEnd' in tmpLeaf;
}

// A {~ that is text, while a template is read.
const _NO_TAG = '{\uFFFF~';

/**
 * A template of the app's own that shows what a link can bring: a filter, or a chosen record. What its tags write into the quotes of an attribute
 * goes through attributeText(). The attribute has the same value as before, unless a quote has cut it off.
 *
 * This only sees an attribute whose element begins in the same template, with a name that is not from a tag. A {~NE:…~} stays: it writes a text of
 * the template, which can end the attribute.
 *
 * @param {any} pPict - The pict instance.
 * @param {any} pTemplate - The template.
 * @return {any}
 */
function attributeTextTemplate(pPict, pTemplate)
{
	if (typeof pTemplate !== 'string')
	{
		return pTemplate;
	}
	// A {~ that begins no tag is text. The app can add a tag later, so what looks like one counts as one, unless another {~ comes before its end.
	const tmpTemplate = pTemplate.replace(/\{~(?!\w(?:(?!\{~)[^])*?~\})/g, (pPiece, pIndex) => (isTag(pPict, pTemplate, pIndex) ? pPiece : _NO_TAG));
	let tmpIsInTag = false;
	let tmpIsInline = false;
	let tmpQuote = '';
	return tmpTemplate.replace(/\{~[^]*?~\}|\{\[[^]*?\]\}|\{<|<(?=[a-z])|(?:=\s*)?["']|>\}?/gi, (pPiece) =>
	{
		// {<…>} is a template inside of this one, up to the first >}. The < and the > of it are not those of an element. Without an end, pict evaluates
		// nothing in it.
		if (pPiece === (tmpIsInline ? '>}' : '{<'))
		{
			tmpIsInline = !tmpIsInline;
			return pPiece;
		}
		if (/^\{[~[]/.test(pPiece))
		{
			if (!tmpQuote || /^\{~(PRSP-|NE:|NotEmpty:)/.test(pPiece))
			{
				return pPiece;
			}
			// {[Record.Value]} stands for the template at that address, and the tag reads an address in brackets the same way.
			return `{~PRSP-Attribute:${ pPiece.startsWith('{[') ? pPiece.slice(1, -1) : pPiece.slice(2, -2) }~}`;
		}
		if (tmpQuote)
		{
			tmpQuote = pPiece.endsWith(tmpQuote) ? '' : tmpQuote;
		}
		else if (/[<>]/.test(pPiece))
		{
			tmpIsInTag = pPiece.endsWith('<');
		}
		else if (tmpIsInTag && pPiece.startsWith('='))
		{
			tmpQuote = pPiece.slice(-1);
		}
		return pPiece;
	}).split(_NO_TAG).join('{~');
}

/**
 * The name of the view that shows a filter. `FilterRenderType` lets a filter look like one of another type: a yes or no is a NumericMatch with
 * the view of a BooleanMatch. `CustomFilterViewHash` only counts when there is such a view.
 *
 * @param {any} pPict - The pict instance.
 * @param {Record<string, any>} pClause - The filter.
 * @return {string}
 */
function filterViewHash(pPict, pClause)
{
	const tmpViewHash = `PRSP-FilterType-${ pClause.FilterRenderType || pClause.Type }`;
	const tmpCustomViewHash = `${ tmpViewHash }-${ pClause.CustomFilterViewHash }`;
	return (pClause.CustomFilterViewHash && (tmpCustomViewHash in pPict.views)) ? tmpCustomViewHash : tmpViewHash;
}

/**
 * Turn on the filters of the address that a page is opened with, in the place of those that are on.
 *
 * @param {any} pPict - The pict instance.
 * @param {string} pExperience - The serialized filter experience as a string.
 * @param {string} pRecordSet - The record set it is for.
 * @return {Promise<void>}
 */
async function applyFilterExperience(pPict, pExperience, pRecordSet)
{
	const tmpFiltersView = pPict.views['PRSP-Filters'];
	if (typeof tmpFiltersView.applyFilterExperience === 'function')
	{
		return tmpFiltersView.applyFilterExperience(pExperience, pRecordSet);
	}
	// An app can have a filter bar of its own that does not extend the one of this module.
	const tmpClauses = await tmpFiltersView.deserializeFilterExperience(pExperience, pRecordSet);
	if (tmpClauses)
	{
		pPict.manifest.setValueByHash(pPict.Bundle, `_ActiveFilterState[${ pRecordSet }].FilterClauses`, tmpClauses);
	}
}

/**
 * Every text in a value, with the names of its fields.
 *
 * @param {any} pValue - The value.
 * @param {string} [pKind] - 'text' for the texts alone, 'name' for the names alone.
 * @return {Array<string>}
 */
function textsOf(pValue, pKind)
{
	/** @type {Array<any>} */
	const tmpTexts = [];
	const tmpSeen = new Set();
	try
	{
		JSON.stringify(pValue, (pKey, pEntry) =>
		{
			tmpTexts.push((pKind !== 'text') && pKey, (pKind !== 'name') && pEntry);
			// The app's code can put a BigInt into a filter, and an object that has itself in it. JSON.stringify() stops at both, so it does not get them.
			const tmpIsNext = (typeof pEntry !== 'bigint') && !tmpSeen.has(pEntry);
			tmpSeen.add(pEntry);
			return tmpIsNext ? pEntry : undefined;
		});
	}
	catch
	{
		// It also stops at a toJSON() that throws.
	}
	return tmpTexts.filter((pText) => typeof pText === 'string');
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
 * The README describes the first one, and says what the other two do. Those are for the templates of this module that show a record, which have
 * them with the option on. While it is off, a tag of the app's own that has one of those two names stays.
 *
 * Four more are for what comes with a link, in every app: {~PRSP-Text:…~} gives it as linkText() does, {~PRSP-Attribute:…~} as attributeText()
 * does, {~PRSP-ScriptArgument:…~} as an argument in a script, and {~PRSP-Comment:…~} is for JSON in a comment, which a > could end. In JSON,
 * \u003e is the same. With an address in brackets, these four give all of what the template there writes that way.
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
		'PRSP-Text': [ (pText) => linkText(pPict, pText) ],
		'PRSP-Attribute': [ attributeText ],
		'PRSP-ScriptArgument': [ (pText) => ((String(Number(pText)) === String(pText)) ? pText : `'${ scriptText(pText) }'`) ],
		'PRSP-Comment': [ (pText) => String(pText).replace(/>/g, '\\u003e') ],
	};
	for (const [ tmpTag, [ fWrite, fPrepare ] ] of Object.entries(tmpTags))
	{
		const tmpKeepOwn = pOnlyMissing || ((tmpTag !== 'RecordText') && !isOptedIn(pPict, 'RecordSetEscapeText'));
		if (tmpKeepOwn && Array.from(`{~${ tmpTag }:`).reduce((pLeaf, pCharacter) => pLeaf?.[pCharacter], pPict.MetaTemplate.ParseTree)?.PatternEnd)
		{
			continue;
		}
		// The template to evaluate for the tag, what to do with the result, and the context for it.
		const fRead = (pHash, pData, pContextArray, pScope, pState) =>
		{
			if (!pHash.startsWith('['))
			{
				// parseTemplate() adds the record to the context, and it is in there already. A template that the tag inside calls has to find the same
				// records under Context[...] as without this tag.
				const tmpHasRecord = Array.isArray(pContextArray) && (pContextArray[pContextArray.length - 1] === pData);
				return [ `{~${ pHash.split(_NO_ADDRESS).join('{[') }~}`, fWrite, tmpHasRecord ? pContextArray.slice(0, -1) : pContextArray ];
			}
			const tmpAddress = pHash.slice(1, -1).trim();
			let tmpNamed = tmpAddress ? pPict.resolveStateFromAddress(tmpAddress, pData, pContextArray, null, pScope, pState) : undefined;
			if (typeof tmpNamed !== 'string')
			{
				pPict.log.warn(`[PRSP] There is no template at the address in {[${ tmpAddress }]}.`);
				tmpNamed = '';
			}
			return fPrepare ? [ fPrepare(pPict, tmpNamed), (pText) => pText, pContextArray ] : [ tmpNamed, fWrite, pContextArray ];
		};
		pPict.MetaTemplate.addPatternBoth(`{~${ tmpTag }:`, '~}', (pHash, pData, pContextArray, ...pRest) =>
		{
			const [ tmpTemplate, fFinish, tmpContextArray ] = fRead(pHash, pData, pContextArray, ...pRest);
			return fFinish(pPict.parseTemplate(tmpTemplate, pData, null, tmpContextArray, ...pRest));
		},
		(pHash, pData, fCallback, pContextArray, ...pRest) =>
		{
			const [ tmpTemplate, fFinish, tmpContextArray ] = fRead(pHash, pData, pContextArray, ...pRest);
			return pPict.parseTemplate(tmpTemplate, pData, (pError, pText) => fCallback(pError, fFinish(pText)), tmpContextArray, ...pRest);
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

module.exports = { isOptedIn, recordText, recordFieldText, recordScriptText, recordScriptArgument, recordFilterText, recordTextTemplate, recordScriptTemplate, recordElementID, recordCell, mapTemplates, replacePieces, recordTemplates, textTemplate, mapTexts, plainText, lookAlike, plainLabel, plainNumber, linkText, linkedText, originalText, requestText, attributeTextTemplate, filterViewHash, applyFilterExperience, textsOf, addRecordTextTags, getWriteFailure };
