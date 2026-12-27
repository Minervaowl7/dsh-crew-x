var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v3/external.js
var external_exports = {};
__export(external_exports, {
  BRAND: () => BRAND,
  DIRTY: () => DIRTY,
  EMPTY_PATH: () => EMPTY_PATH,
  INVALID: () => INVALID,
  NEVER: () => NEVER,
  OK: () => OK,
  ParseStatus: () => ParseStatus,
  Schema: () => ZodType,
  ZodAny: () => ZodAny,
  ZodArray: () => ZodArray,
  ZodBigInt: () => ZodBigInt,
  ZodBoolean: () => ZodBoolean,
  ZodBranded: () => ZodBranded,
  ZodCatch: () => ZodCatch,
  ZodDate: () => ZodDate,
  ZodDefault: () => ZodDefault,
  ZodDiscriminatedUnion: () => ZodDiscriminatedUnion,
  ZodEffects: () => ZodEffects,
  ZodEnum: () => ZodEnum,
  ZodError: () => ZodError,
  ZodFirstPartyTypeKind: () => ZodFirstPartyTypeKind,
  ZodFunction: () => ZodFunction,
  ZodIntersection: () => ZodIntersection,
  ZodIssueCode: () => ZodIssueCode,
  ZodLazy: () => ZodLazy,
  ZodLiteral: () => ZodLiteral,
  ZodMap: () => ZodMap,
  ZodNaN: () => ZodNaN,
  ZodNativeEnum: () => ZodNativeEnum,
  ZodNever: () => ZodNever,
  ZodNull: () => ZodNull,
  ZodNullable: () => ZodNullable,
  ZodNumber: () => ZodNumber,
  ZodObject: () => ZodObject,
  ZodOptional: () => ZodOptional,
  ZodParsedType: () => ZodParsedType,
  ZodPipeline: () => ZodPipeline,
  ZodPromise: () => ZodPromise,
  ZodReadonly: () => ZodReadonly,
  ZodRecord: () => ZodRecord,
  ZodSchema: () => ZodType,
  ZodSet: () => ZodSet,
  ZodString: () => ZodString,
  ZodSymbol: () => ZodSymbol,
  ZodTransformer: () => ZodEffects,
  ZodTuple: () => ZodTuple,
  ZodType: () => ZodType,
  ZodUndefined: () => ZodUndefined,
  ZodUnion: () => ZodUnion,
  ZodUnknown: () => ZodUnknown,
  ZodVoid: () => ZodVoid,
  addIssueToContext: () => addIssueToContext,
  any: () => anyType,
  array: () => arrayType,
  bigint: () => bigIntType,
  boolean: () => booleanType,
  coerce: () => coerce,
  custom: () => custom,
  date: () => dateType,
  datetimeRegex: () => datetimeRegex,
  defaultErrorMap: () => en_default,
  discriminatedUnion: () => discriminatedUnionType,
  effect: () => effectsType,
  enum: () => enumType,
  function: () => functionType,
  getErrorMap: () => getErrorMap,
  getParsedType: () => getParsedType,
  instanceof: () => instanceOfType,
  intersection: () => intersectionType,
  isAborted: () => isAborted,
  isAsync: () => isAsync,
  isDirty: () => isDirty,
  isValid: () => isValid,
  late: () => late,
  lazy: () => lazyType,
  literal: () => literalType,
  makeIssue: () => makeIssue,
  map: () => mapType,
  nan: () => nanType,
  nativeEnum: () => nativeEnumType,
  never: () => neverType,
  null: () => nullType,
  nullable: () => nullableType,
  number: () => numberType,
  object: () => objectType,
  objectUtil: () => objectUtil,
  oboolean: () => oboolean,
  onumber: () => onumber,
  optional: () => optionalType,
  ostring: () => ostring,
  pipeline: () => pipelineType,
  preprocess: () => preprocessType,
  promise: () => promiseType,
  quotelessJson: () => quotelessJson,
  record: () => recordType,
  set: () => setType,
  setErrorMap: () => setErrorMap,
  strictObject: () => strictObjectType,
  string: () => stringType,
  symbol: () => symbolType,
  transformer: () => effectsType,
  tuple: () => tupleType,
  undefined: () => undefinedType,
  union: () => unionType,
  unknown: () => unknownType,
  util: () => util,
  void: () => voidType
});

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v3/helpers/util.js
var util;
(function(util2) {
  util2.assertEqual = (_) => {
  };
  function assertIs2(_arg) {
  }
  util2.assertIs = assertIs2;
  function assertNever2(_x) {
    throw new Error();
  }
  util2.assertNever = assertNever2;
  util2.arrayToEnum = (items) => {
    const obj = {};
    for (const item of items) {
      obj[item] = item;
    }
    return obj;
  };
  util2.getValidEnumValues = (obj) => {
    const validKeys = util2.objectKeys(obj).filter((k) => typeof obj[obj[k]] !== "number");
    const filtered = {};
    for (const k of validKeys) {
      filtered[k] = obj[k];
    }
    return util2.objectValues(filtered);
  };
  util2.objectValues = (obj) => {
    return util2.objectKeys(obj).map(function(e) {
      return obj[e];
    });
  };
  util2.objectKeys = typeof Object.keys === "function" ? (obj) => Object.keys(obj) : (object3) => {
    const keys = [];
    for (const key in object3) {
      if (Object.prototype.hasOwnProperty.call(object3, key)) {
        keys.push(key);
      }
    }
    return keys;
  };
  util2.find = (arr, checker) => {
    for (const item of arr) {
      if (checker(item))
        return item;
    }
    return void 0;
  };
  util2.isInteger = typeof Number.isInteger === "function" ? (val) => Number.isInteger(val) : (val) => typeof val === "number" && Number.isFinite(val) && Math.floor(val) === val;
  function joinValues2(array2, separator = " | ") {
    return array2.map((val) => typeof val === "string" ? `'${val}'` : val).join(separator);
  }
  util2.joinValues = joinValues2;
  util2.jsonStringifyReplacer = (_, value) => {
    if (typeof value === "bigint") {
      return value.toString();
    }
    return value;
  };
})(util || (util = {}));
var objectUtil;
(function(objectUtil2) {
  objectUtil2.mergeShapes = (first, second) => {
    return {
      ...first,
      ...second
      // second overwrites first
    };
  };
})(objectUtil || (objectUtil = {}));
var ZodParsedType = util.arrayToEnum([
  "string",
  "nan",
  "number",
  "integer",
  "float",
  "boolean",
  "date",
  "bigint",
  "symbol",
  "function",
  "undefined",
  "null",
  "array",
  "object",
  "unknown",
  "promise",
  "void",
  "never",
  "map",
  "set"
]);
var getParsedType = (data) => {
  const t = typeof data;
  switch (t) {
    case "undefined":
      return ZodParsedType.undefined;
    case "string":
      return ZodParsedType.string;
    case "number":
      return Number.isNaN(data) ? ZodParsedType.nan : ZodParsedType.number;
    case "boolean":
      return ZodParsedType.boolean;
    case "function":
      return ZodParsedType.function;
    case "bigint":
      return ZodParsedType.bigint;
    case "symbol":
      return ZodParsedType.symbol;
    case "object":
      if (Array.isArray(data)) {
        return ZodParsedType.array;
      }
      if (data === null) {
        return ZodParsedType.null;
      }
      if (data.then && typeof data.then === "function" && data.catch && typeof data.catch === "function") {
        return ZodParsedType.promise;
      }
      if (typeof Map !== "undefined" && data instanceof Map) {
        return ZodParsedType.map;
      }
      if (typeof Set !== "undefined" && data instanceof Set) {
        return ZodParsedType.set;
      }
      if (typeof Date !== "undefined" && data instanceof Date) {
        return ZodParsedType.date;
      }
      return ZodParsedType.object;
    default:
      return ZodParsedType.unknown;
  }
};

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v3/ZodError.js
var ZodIssueCode = util.arrayToEnum([
  "invalid_type",
  "invalid_literal",
  "custom",
  "invalid_union",
  "invalid_union_discriminator",
  "invalid_enum_value",
  "unrecognized_keys",
  "invalid_arguments",
  "invalid_return_type",
  "invalid_date",
  "invalid_string",
  "too_small",
  "too_big",
  "invalid_intersection_types",
  "not_multiple_of",
  "not_finite"
]);
var quotelessJson = (obj) => {
  const json = JSON.stringify(obj, null, 2);
  return json.replace(/"([^"]+)":/g, "$1:");
};
var ZodError = class _ZodError extends Error {
  get errors() {
    return this.issues;
  }
  constructor(issues) {
    super();
    this.issues = [];
    this.addIssue = (sub) => {
      this.issues = [...this.issues, sub];
    };
    this.addIssues = (subs = []) => {
      this.issues = [...this.issues, ...subs];
    };
    const actualProto = new.target.prototype;
    if (Object.setPrototypeOf) {
      Object.setPrototypeOf(this, actualProto);
    } else {
      this.__proto__ = actualProto;
    }
    this.name = "ZodError";
    this.issues = issues;
  }
  format(_mapper) {
    const mapper = _mapper || function(issue2) {
      return issue2.message;
    };
    const fieldErrors = { _errors: [] };
    const processError = (error2) => {
      for (const issue2 of error2.issues) {
        if (issue2.code === "invalid_union") {
          issue2.unionErrors.map(processError);
        } else if (issue2.code === "invalid_return_type") {
          processError(issue2.returnTypeError);
        } else if (issue2.code === "invalid_arguments") {
          processError(issue2.argumentsError);
        } else if (issue2.path.length === 0) {
          fieldErrors._errors.push(mapper(issue2));
        } else {
          let curr = fieldErrors;
          let i = 0;
          while (i < issue2.path.length) {
            const el = issue2.path[i];
            const terminal = i === issue2.path.length - 1;
            if (!terminal) {
              curr[el] = curr[el] || { _errors: [] };
            } else {
              curr[el] = curr[el] || { _errors: [] };
              curr[el]._errors.push(mapper(issue2));
            }
            curr = curr[el];
            i++;
          }
        }
      }
    };
    processError(this);
    return fieldErrors;
  }
  static assert(value) {
    if (!(value instanceof _ZodError)) {
      throw new Error(`Not a ZodError: ${value}`);
    }
  }
  toString() {
    return this.message;
  }
  get message() {
    return JSON.stringify(this.issues, util.jsonStringifyReplacer, 2);
  }
  get isEmpty() {
    return this.issues.length === 0;
  }
  flatten(mapper = (issue2) => issue2.message) {
    const fieldErrors = {};
    const formErrors = [];
    for (const sub of this.issues) {
      if (sub.path.length > 0) {
        const firstEl = sub.path[0];
        fieldErrors[firstEl] = fieldErrors[firstEl] || [];
        fieldErrors[firstEl].push(mapper(sub));
      } else {
        formErrors.push(mapper(sub));
      }
    }
    return { formErrors, fieldErrors };
  }
  get formErrors() {
    return this.flatten();
  }
};
ZodError.create = (issues) => {
  const error2 = new ZodError(issues);
  return error2;
};

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v3/locales/en.js
var errorMap = (issue2, _ctx) => {
  let message;
  switch (issue2.code) {
    case ZodIssueCode.invalid_type:
      if (issue2.received === ZodParsedType.undefined) {
        message = "Required";
      } else {
        message = `Expected ${issue2.expected}, received ${issue2.received}`;
      }
      break;
    case ZodIssueCode.invalid_literal:
      message = `Invalid literal value, expected ${JSON.stringify(issue2.expected, util.jsonStringifyReplacer)}`;
      break;
    case ZodIssueCode.unrecognized_keys:
      message = `Unrecognized key(s) in object: ${util.joinValues(issue2.keys, ", ")}`;
      break;
    case ZodIssueCode.invalid_union:
      message = `Invalid input`;
      break;
    case ZodIssueCode.invalid_union_discriminator:
      message = `Invalid discriminator value. Expected ${util.joinValues(issue2.options)}`;
      break;
    case ZodIssueCode.invalid_enum_value:
      message = `Invalid enum value. Expected ${util.joinValues(issue2.options)}, received '${issue2.received}'`;
      break;
    case ZodIssueCode.invalid_arguments:
      message = `Invalid function arguments`;
      break;
    case ZodIssueCode.invalid_return_type:
      message = `Invalid function return type`;
      break;
    case ZodIssueCode.invalid_date:
      message = `Invalid date`;
      break;
    case ZodIssueCode.invalid_string:
      if (typeof issue2.validation === "object") {
        if ("includes" in issue2.validation) {
          message = `Invalid input: must include "${issue2.validation.includes}"`;
          if (typeof issue2.validation.position === "number") {
            message = `${message} at one or more positions greater than or equal to ${issue2.validation.position}`;
          }
        } else if ("startsWith" in issue2.validation) {
          message = `Invalid input: must start with "${issue2.validation.startsWith}"`;
        } else if ("endsWith" in issue2.validation) {
          message = `Invalid input: must end with "${issue2.validation.endsWith}"`;
        } else {
          util.assertNever(issue2.validation);
        }
      } else if (issue2.validation !== "regex") {
        message = `Invalid ${issue2.validation}`;
      } else {
        message = "Invalid";
      }
      break;
    case ZodIssueCode.too_small:
      if (issue2.type === "array")
        message = `Array must contain ${issue2.exact ? "exactly" : issue2.inclusive ? `at least` : `more than`} ${issue2.minimum} element(s)`;
      else if (issue2.type === "string")
        message = `String must contain ${issue2.exact ? "exactly" : issue2.inclusive ? `at least` : `over`} ${issue2.minimum} character(s)`;
      else if (issue2.type === "number")
        message = `Number must be ${issue2.exact ? `exactly equal to ` : issue2.inclusive ? `greater than or equal to ` : `greater than `}${issue2.minimum}`;
      else if (issue2.type === "bigint")
        message = `Number must be ${issue2.exact ? `exactly equal to ` : issue2.inclusive ? `greater than or equal to ` : `greater than `}${issue2.minimum}`;
      else if (issue2.type === "date")
        message = `Date must be ${issue2.exact ? `exactly equal to ` : issue2.inclusive ? `greater than or equal to ` : `greater than `}${new Date(Number(issue2.minimum))}`;
      else
        message = "Invalid input";
      break;
    case ZodIssueCode.too_big:
      if (issue2.type === "array")
        message = `Array must contain ${issue2.exact ? `exactly` : issue2.inclusive ? `at most` : `less than`} ${issue2.maximum} element(s)`;
      else if (issue2.type === "string")
        message = `String must contain ${issue2.exact ? `exactly` : issue2.inclusive ? `at most` : `under`} ${issue2.maximum} character(s)`;
      else if (issue2.type === "number")
        message = `Number must be ${issue2.exact ? `exactly` : issue2.inclusive ? `less than or equal to` : `less than`} ${issue2.maximum}`;
      else if (issue2.type === "bigint")
        message = `BigInt must be ${issue2.exact ? `exactly` : issue2.inclusive ? `less than or equal to` : `less than`} ${issue2.maximum}`;
      else if (issue2.type === "date")
        message = `Date must be ${issue2.exact ? `exactly` : issue2.inclusive ? `smaller than or equal to` : `smaller than`} ${new Date(Number(issue2.maximum))}`;
      else
        message = "Invalid input";
      break;
    case ZodIssueCode.custom:
      message = `Invalid input`;
      break;
    case ZodIssueCode.invalid_intersection_types:
      message = `Intersection results could not be merged`;
      break;
    case ZodIssueCode.not_multiple_of:
      message = `Number must be a multiple of ${issue2.multipleOf}`;
      break;
    case ZodIssueCode.not_finite:
      message = "Number must be finite";
      break;
    default:
      message = _ctx.defaultError;
      util.assertNever(issue2);
  }
  return { message };
};
var en_default = errorMap;

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v3/errors.js
var overrideErrorMap = en_default;
function setErrorMap(map) {
  overrideErrorMap = map;
}
function getErrorMap() {
  return overrideErrorMap;
}

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v3/helpers/parseUtil.js
var makeIssue = (params) => {
  const { data, path, errorMaps, issueData } = params;
  const fullPath = [...path, ...issueData.path || []];
  const fullIssue = {
    ...issueData,
    path: fullPath
  };
  if (issueData.message !== void 0) {
    return {
      ...issueData,
      path: fullPath,
      message: issueData.message
    };
  }
  let errorMessage = "";
  const maps = errorMaps.filter((m) => !!m).slice().reverse();
  for (const map of maps) {
    errorMessage = map(fullIssue, { data, defaultError: errorMessage }).message;
  }
  return {
    ...issueData,
    path: fullPath,
    message: errorMessage
  };
};
var EMPTY_PATH = [];
function addIssueToContext(ctx, issueData) {
  const overrideMap = getErrorMap();
  const issue2 = makeIssue({
    issueData,
    data: ctx.data,
    path: ctx.path,
    errorMaps: [
      ctx.common.contextualErrorMap,
      // contextual error map is first priority
      ctx.schemaErrorMap,
      // then schema-bound map if available
      overrideMap,
      // then global override map
      overrideMap === en_default ? void 0 : en_default
      // then global default map
    ].filter((x) => !!x)
  });
  ctx.common.issues.push(issue2);
}
var ParseStatus = class _ParseStatus {
  constructor() {
    this.value = "valid";
  }
  dirty() {
    if (this.value === "valid")
      this.value = "dirty";
  }
  abort() {
    if (this.value !== "aborted")
      this.value = "aborted";
  }
  static mergeArray(status, results) {
    const arrayValue = [];
    for (const s of results) {
      if (s.status === "aborted")
        return INVALID;
      if (s.status === "dirty")
        status.dirty();
      arrayValue.push(s.value);
    }
    return { status: status.value, value: arrayValue };
  }
  static async mergeObjectAsync(status, pairs) {
    const syncPairs = [];
    for (const pair of pairs) {
      const key = await pair.key;
      const value = await pair.value;
      syncPairs.push({
        key,
        value
      });
    }
    return _ParseStatus.mergeObjectSync(status, syncPairs);
  }
  static mergeObjectSync(status, pairs) {
    const finalObject = {};
    for (const pair of pairs) {
      const { key, value } = pair;
      if (key.status === "aborted")
        return INVALID;
      if (value.status === "aborted")
        return INVALID;
      if (key.status === "dirty")
        status.dirty();
      if (value.status === "dirty")
        status.dirty();
      if (key.value !== "__proto__" && (typeof value.value !== "undefined" || pair.alwaysSet)) {
        finalObject[key.value] = value.value;
      }
    }
    return { status: status.value, value: finalObject };
  }
};
var INVALID = Object.freeze({
  status: "aborted"
});
var DIRTY = (value) => ({ status: "dirty", value });
var OK = (value) => ({ status: "valid", value });
var isAborted = (x) => x.status === "aborted";
var isDirty = (x) => x.status === "dirty";
var isValid = (x) => x.status === "valid";
var isAsync = (x) => typeof Promise !== "undefined" && x instanceof Promise;

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v3/helpers/errorUtil.js
var errorUtil;
(function(errorUtil2) {
  errorUtil2.errToObj = (message) => typeof message === "string" ? { message } : message || {};
  errorUtil2.toString = (message) => typeof message === "string" ? message : message?.message;
})(errorUtil || (errorUtil = {}));

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v3/types.js
var ParseInputLazyPath = class {
  constructor(parent, value, path, key) {
    this._cachedPath = [];
    this.parent = parent;
    this.data = value;
    this._path = path;
    this._key = key;
  }
  get path() {
    if (!this._cachedPath.length) {
      if (Array.isArray(this._key)) {
        this._cachedPath.push(...this._path, ...this._key);
      } else {
        this._cachedPath.push(...this._path, this._key);
      }
    }
    return this._cachedPath;
  }
};
var handleResult = (ctx, result) => {
  if (isValid(result)) {
    return { success: true, data: result.value };
  } else {
    if (!ctx.common.issues.length) {
      throw new Error("Validation failed but no issues detected.");
    }
    return {
      success: false,
      get error() {
        if (this._error)
          return this._error;
        const error2 = new ZodError(ctx.common.issues);
        this._error = error2;
        return this._error;
      }
    };
  }
};
function processCreateParams(params) {
  if (!params)
    return {};
  const { errorMap: errorMap2, invalid_type_error, required_error, description } = params;
  if (errorMap2 && (invalid_type_error || required_error)) {
    throw new Error(`Can't use "invalid_type_error" or "required_error" in conjunction with custom error map.`);
  }
  if (errorMap2)
    return { errorMap: errorMap2, description };
  const customMap = (iss, ctx) => {
    const { message } = params;
    if (iss.code === "invalid_enum_value") {
      return { message: message ?? ctx.defaultError };
    }
    if (typeof ctx.data === "undefined") {
      return { message: message ?? required_error ?? ctx.defaultError };
    }
    if (iss.code !== "invalid_type")
      return { message: ctx.defaultError };
    return { message: message ?? invalid_type_error ?? ctx.defaultError };
  };
  return { errorMap: customMap, description };
}
var ZodType = class {
  get description() {
    return this._def.description;
  }
  _getType(input) {
    return getParsedType(input.data);
  }
  _getOrReturnCtx(input, ctx) {
    return ctx || {
      common: input.parent.common,
      data: input.data,
      parsedType: getParsedType(input.data),
      schemaErrorMap: this._def.errorMap,
      path: input.path,
      parent: input.parent
    };
  }
  _processInputParams(input) {
    return {
      status: new ParseStatus(),
      ctx: {
        common: input.parent.common,
        data: input.data,
        parsedType: getParsedType(input.data),
        schemaErrorMap: this._def.errorMap,
        path: input.path,
        parent: input.parent
      }
    };
  }
  _parseSync(input) {
    const result = this._parse(input);
    if (isAsync(result)) {
      throw new Error("Synchronous parse encountered promise.");
    }
    return result;
  }
  _parseAsync(input) {
    const result = this._parse(input);
    return Promise.resolve(result);
  }
  parse(data, params) {
    const result = this.safeParse(data, params);
    if (result.success)
      return result.data;
    throw result.error;
  }
  safeParse(data, params) {
    const ctx = {
      common: {
        issues: [],
        async: params?.async ?? false,
        contextualErrorMap: params?.errorMap
      },
      path: params?.path || [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    const result = this._parseSync({ data, path: ctx.path, parent: ctx });
    return handleResult(ctx, result);
  }
  "~validate"(data) {
    const ctx = {
      common: {
        issues: [],
        async: !!this["~standard"].async
      },
      path: [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    if (!this["~standard"].async) {
      try {
        const result = this._parseSync({ data, path: [], parent: ctx });
        return isValid(result) ? {
          value: result.value
        } : {
          issues: ctx.common.issues
        };
      } catch (err) {
        if (err?.message?.toLowerCase()?.includes("encountered")) {
          this["~standard"].async = true;
        }
        ctx.common = {
          issues: [],
          async: true
        };
      }
    }
    return this._parseAsync({ data, path: [], parent: ctx }).then((result) => isValid(result) ? {
      value: result.value
    } : {
      issues: ctx.common.issues
    });
  }
  async parseAsync(data, params) {
    const result = await this.safeParseAsync(data, params);
    if (result.success)
      return result.data;
    throw result.error;
  }
  async safeParseAsync(data, params) {
    const ctx = {
      common: {
        issues: [],
        contextualErrorMap: params?.errorMap,
        async: true
      },
      path: params?.path || [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    const maybeAsyncResult = this._parse({ data, path: ctx.path, parent: ctx });
    const result = await (isAsync(maybeAsyncResult) ? maybeAsyncResult : Promise.resolve(maybeAsyncResult));
    return handleResult(ctx, result);
  }
  refine(check2, message) {
    const getIssueProperties = (val) => {
      if (typeof message === "string" || typeof message === "undefined") {
        return { message };
      } else if (typeof message === "function") {
        return message(val);
      } else {
        return message;
      }
    };
    return this._refinement((val, ctx) => {
      const result = check2(val);
      const setError = () => ctx.addIssue({
        code: ZodIssueCode.custom,
        ...getIssueProperties(val)
      });
      if (typeof Promise !== "undefined" && result instanceof Promise) {
        return result.then((data) => {
          if (!data) {
            setError();
            return false;
          } else {
            return true;
          }
        });
      }
      if (!result) {
        setError();
        return false;
      } else {
        return true;
      }
    });
  }
  refinement(check2, refinementData) {
    return this._refinement((val, ctx) => {
      if (!check2(val)) {
        ctx.addIssue(typeof refinementData === "function" ? refinementData(val, ctx) : refinementData);
        return false;
      } else {
        return true;
      }
    });
  }
  _refinement(refinement) {
    return new ZodEffects({
      schema: this,
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      effect: { type: "refinement", refinement }
    });
  }
  superRefine(refinement) {
    return this._refinement(refinement);
  }
  constructor(def) {
    this.spa = this.safeParseAsync;
    this._def = def;
    this.parse = this.parse.bind(this);
    this.safeParse = this.safeParse.bind(this);
    this.parseAsync = this.parseAsync.bind(this);
    this.safeParseAsync = this.safeParseAsync.bind(this);
    this.spa = this.spa.bind(this);
    this.refine = this.refine.bind(this);
    this.refinement = this.refinement.bind(this);
    this.superRefine = this.superRefine.bind(this);
    this.optional = this.optional.bind(this);
    this.nullable = this.nullable.bind(this);
    this.nullish = this.nullish.bind(this);
    this.array = this.array.bind(this);
    this.promise = this.promise.bind(this);
    this.or = this.or.bind(this);
    this.and = this.and.bind(this);
    this.transform = this.transform.bind(this);
    this.brand = this.brand.bind(this);
    this.default = this.default.bind(this);
    this.catch = this.catch.bind(this);
    this.describe = this.describe.bind(this);
    this.pipe = this.pipe.bind(this);
    this.readonly = this.readonly.bind(this);
    this.isNullable = this.isNullable.bind(this);
    this.isOptional = this.isOptional.bind(this);
    this["~standard"] = {
      version: 1,
      vendor: "zod",
      validate: (data) => this["~validate"](data)
    };
  }
  optional() {
    return ZodOptional.create(this, this._def);
  }
  nullable() {
    return ZodNullable.create(this, this._def);
  }
  nullish() {
    return this.nullable().optional();
  }
  array() {
    return ZodArray.create(this);
  }
  promise() {
    return ZodPromise.create(this, this._def);
  }
  or(option) {
    return ZodUnion.create([this, option], this._def);
  }
  and(incoming) {
    return ZodIntersection.create(this, incoming, this._def);
  }
  transform(transform2) {
    return new ZodEffects({
      ...processCreateParams(this._def),
      schema: this,
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      effect: { type: "transform", transform: transform2 }
    });
  }
  default(def) {
    const defaultValueFunc = typeof def === "function" ? def : () => def;
    return new ZodDefault({
      ...processCreateParams(this._def),
      innerType: this,
      defaultValue: defaultValueFunc,
      typeName: ZodFirstPartyTypeKind.ZodDefault
    });
  }
  brand() {
    return new ZodBranded({
      typeName: ZodFirstPartyTypeKind.ZodBranded,
      type: this,
      ...processCreateParams(this._def)
    });
  }
  catch(def) {
    const catchValueFunc = typeof def === "function" ? def : () => def;
    return new ZodCatch({
      ...processCreateParams(this._def),
      innerType: this,
      catchValue: catchValueFunc,
      typeName: ZodFirstPartyTypeKind.ZodCatch
    });
  }
  describe(description) {
    const This = this.constructor;
    return new This({
      ...this._def,
      description
    });
  }
  pipe(target) {
    return ZodPipeline.create(this, target);
  }
  readonly() {
    return ZodReadonly.create(this);
  }
  isOptional() {
    return this.safeParse(void 0).success;
  }
  isNullable() {
    return this.safeParse(null).success;
  }
};
var cuidRegex = /^c[^\s-]{8,}$/i;
var cuid2Regex = /^[0-9a-z]+$/;
var ulidRegex = /^[0-9A-HJKMNP-TV-Z]{26}$/i;
var uuidRegex = /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/i;
var nanoidRegex = /^[a-z0-9_-]{21}$/i;
var jwtRegex = /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]*$/;
var durationRegex = /^[-+]?P(?!$)(?:(?:[-+]?\d+Y)|(?:[-+]?\d+[.,]\d+Y$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:(?:[-+]?\d+W)|(?:[-+]?\d+[.,]\d+W$))?(?:(?:[-+]?\d+D)|(?:[-+]?\d+[.,]\d+D$))?(?:T(?=[\d+-])(?:(?:[-+]?\d+H)|(?:[-+]?\d+[.,]\d+H$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:[-+]?\d+(?:[.,]\d+)?S)?)??$/;
var emailRegex = /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i;
var _emojiRegex = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`;
var emojiRegex;
var ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
var ipv4CidrRegex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/(3[0-2]|[12]?[0-9])$/;
var ipv6Regex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/;
var ipv6CidrRegex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
var base64Regex = /^([0-9a-zA-Z+/]{4})*(([0-9a-zA-Z+/]{2}==)|([0-9a-zA-Z+/]{3}=))?$/;
var base64urlRegex = /^([0-9a-zA-Z-_]{4})*(([0-9a-zA-Z-_]{2}(==)?)|([0-9a-zA-Z-_]{3}(=)?))?$/;
var dateRegexSource = `((\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-((0[13578]|1[02])-(0[1-9]|[12]\\d|3[01])|(0[469]|11)-(0[1-9]|[12]\\d|30)|(02)-(0[1-9]|1\\d|2[0-8])))`;
var dateRegex = new RegExp(`^${dateRegexSource}$`);
function timeRegexSource(args) {
  let secondsRegexSource = `[0-5]\\d`;
  if (args.precision) {
    secondsRegexSource = `${secondsRegexSource}\\.\\d{${args.precision}}`;
  } else if (args.precision == null) {
    secondsRegexSource = `${secondsRegexSource}(\\.\\d+)?`;
  }
  const secondsQuantifier = args.precision ? "+" : "?";
  return `([01]\\d|2[0-3]):[0-5]\\d(:${secondsRegexSource})${secondsQuantifier}`;
}
function timeRegex(args) {
  return new RegExp(`^${timeRegexSource(args)}$`);
}
function datetimeRegex(args) {
  let regex = `${dateRegexSource}T${timeRegexSource(args)}`;
  const opts = [];
  opts.push(args.local ? `Z?` : `Z`);
  if (args.offset)
    opts.push(`([+-]\\d{2}:?\\d{2})`);
  regex = `${regex}(${opts.join("|")})`;
  return new RegExp(`^${regex}$`);
}
function isValidIP(ip, version2) {
  if ((version2 === "v4" || !version2) && ipv4Regex.test(ip)) {
    return true;
  }
  if ((version2 === "v6" || !version2) && ipv6Regex.test(ip)) {
    return true;
  }
  return false;
}
function isValidJWT(jwt, alg) {
  if (!jwtRegex.test(jwt))
    return false;
  try {
    const [header] = jwt.split(".");
    if (!header)
      return false;
    const base642 = header.replace(/-/g, "+").replace(/_/g, "/").padEnd(header.length + (4 - header.length % 4) % 4, "=");
    const decoded = JSON.parse(atob(base642));
    if (typeof decoded !== "object" || decoded === null)
      return false;
    if ("typ" in decoded && decoded?.typ !== "JWT")
      return false;
    if (!decoded.alg)
      return false;
    if (alg && decoded.alg !== alg)
      return false;
    return true;
  } catch {
    return false;
  }
}
function isValidCidr(ip, version2) {
  if ((version2 === "v4" || !version2) && ipv4CidrRegex.test(ip)) {
    return true;
  }
  if ((version2 === "v6" || !version2) && ipv6CidrRegex.test(ip)) {
    return true;
  }
  return false;
}
var ZodString = class _ZodString2 extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = String(input.data);
    }
    const parsedType2 = this._getType(input);
    if (parsedType2 !== ZodParsedType.string) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.string,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    const status = new ParseStatus();
    let ctx = void 0;
    for (const check2 of this._def.checks) {
      if (check2.kind === "min") {
        if (input.data.length < check2.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: check2.value,
            type: "string",
            inclusive: true,
            exact: false,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "max") {
        if (input.data.length > check2.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: check2.value,
            type: "string",
            inclusive: true,
            exact: false,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "length") {
        const tooBig = input.data.length > check2.value;
        const tooSmall = input.data.length < check2.value;
        if (tooBig || tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          if (tooBig) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_big,
              maximum: check2.value,
              type: "string",
              inclusive: true,
              exact: true,
              message: check2.message
            });
          } else if (tooSmall) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_small,
              minimum: check2.value,
              type: "string",
              inclusive: true,
              exact: true,
              message: check2.message
            });
          }
          status.dirty();
        }
      } else if (check2.kind === "email") {
        if (!emailRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "email",
            code: ZodIssueCode.invalid_string,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "emoji") {
        if (!emojiRegex) {
          emojiRegex = new RegExp(_emojiRegex, "u");
        }
        if (!emojiRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "emoji",
            code: ZodIssueCode.invalid_string,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "uuid") {
        if (!uuidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "uuid",
            code: ZodIssueCode.invalid_string,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "nanoid") {
        if (!nanoidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "nanoid",
            code: ZodIssueCode.invalid_string,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "cuid") {
        if (!cuidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cuid",
            code: ZodIssueCode.invalid_string,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "cuid2") {
        if (!cuid2Regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cuid2",
            code: ZodIssueCode.invalid_string,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "ulid") {
        if (!ulidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "ulid",
            code: ZodIssueCode.invalid_string,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "url") {
        try {
          new URL(input.data);
        } catch {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "url",
            code: ZodIssueCode.invalid_string,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "regex") {
        check2.regex.lastIndex = 0;
        const testResult = check2.regex.test(input.data);
        if (!testResult) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "regex",
            code: ZodIssueCode.invalid_string,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "trim") {
        input.data = input.data.trim();
      } else if (check2.kind === "includes") {
        if (!input.data.includes(check2.value, check2.position)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { includes: check2.value, position: check2.position },
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "toLowerCase") {
        input.data = input.data.toLowerCase();
      } else if (check2.kind === "toUpperCase") {
        input.data = input.data.toUpperCase();
      } else if (check2.kind === "startsWith") {
        if (!input.data.startsWith(check2.value)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { startsWith: check2.value },
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "endsWith") {
        if (!input.data.endsWith(check2.value)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { endsWith: check2.value },
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "datetime") {
        const regex = datetimeRegex(check2);
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "datetime",
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "date") {
        const regex = dateRegex;
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "date",
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "time") {
        const regex = timeRegex(check2);
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "time",
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "duration") {
        if (!durationRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "duration",
            code: ZodIssueCode.invalid_string,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "ip") {
        if (!isValidIP(input.data, check2.version)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "ip",
            code: ZodIssueCode.invalid_string,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "jwt") {
        if (!isValidJWT(input.data, check2.alg)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "jwt",
            code: ZodIssueCode.invalid_string,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "cidr") {
        if (!isValidCidr(input.data, check2.version)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cidr",
            code: ZodIssueCode.invalid_string,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "base64") {
        if (!base64Regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "base64",
            code: ZodIssueCode.invalid_string,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "base64url") {
        if (!base64urlRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "base64url",
            code: ZodIssueCode.invalid_string,
            message: check2.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check2);
      }
    }
    return { status: status.value, value: input.data };
  }
  _regex(regex, validation, message) {
    return this.refinement((data) => regex.test(data), {
      validation,
      code: ZodIssueCode.invalid_string,
      ...errorUtil.errToObj(message)
    });
  }
  _addCheck(check2) {
    return new _ZodString2({
      ...this._def,
      checks: [...this._def.checks, check2]
    });
  }
  email(message) {
    return this._addCheck({ kind: "email", ...errorUtil.errToObj(message) });
  }
  url(message) {
    return this._addCheck({ kind: "url", ...errorUtil.errToObj(message) });
  }
  emoji(message) {
    return this._addCheck({ kind: "emoji", ...errorUtil.errToObj(message) });
  }
  uuid(message) {
    return this._addCheck({ kind: "uuid", ...errorUtil.errToObj(message) });
  }
  nanoid(message) {
    return this._addCheck({ kind: "nanoid", ...errorUtil.errToObj(message) });
  }
  cuid(message) {
    return this._addCheck({ kind: "cuid", ...errorUtil.errToObj(message) });
  }
  cuid2(message) {
    return this._addCheck({ kind: "cuid2", ...errorUtil.errToObj(message) });
  }
  ulid(message) {
    return this._addCheck({ kind: "ulid", ...errorUtil.errToObj(message) });
  }
  base64(message) {
    return this._addCheck({ kind: "base64", ...errorUtil.errToObj(message) });
  }
  base64url(message) {
    return this._addCheck({
      kind: "base64url",
      ...errorUtil.errToObj(message)
    });
  }
  jwt(options) {
    return this._addCheck({ kind: "jwt", ...errorUtil.errToObj(options) });
  }
  ip(options) {
    return this._addCheck({ kind: "ip", ...errorUtil.errToObj(options) });
  }
  cidr(options) {
    return this._addCheck({ kind: "cidr", ...errorUtil.errToObj(options) });
  }
  datetime(options) {
    if (typeof options === "string") {
      return this._addCheck({
        kind: "datetime",
        precision: null,
        offset: false,
        local: false,
        message: options
      });
    }
    return this._addCheck({
      kind: "datetime",
      precision: typeof options?.precision === "undefined" ? null : options?.precision,
      offset: options?.offset ?? false,
      local: options?.local ?? false,
      ...errorUtil.errToObj(options?.message)
    });
  }
  date(message) {
    return this._addCheck({ kind: "date", message });
  }
  time(options) {
    if (typeof options === "string") {
      return this._addCheck({
        kind: "time",
        precision: null,
        message: options
      });
    }
    return this._addCheck({
      kind: "time",
      precision: typeof options?.precision === "undefined" ? null : options?.precision,
      ...errorUtil.errToObj(options?.message)
    });
  }
  duration(message) {
    return this._addCheck({ kind: "duration", ...errorUtil.errToObj(message) });
  }
  regex(regex, message) {
    return this._addCheck({
      kind: "regex",
      regex,
      ...errorUtil.errToObj(message)
    });
  }
  includes(value, options) {
    return this._addCheck({
      kind: "includes",
      value,
      position: options?.position,
      ...errorUtil.errToObj(options?.message)
    });
  }
  startsWith(value, message) {
    return this._addCheck({
      kind: "startsWith",
      value,
      ...errorUtil.errToObj(message)
    });
  }
  endsWith(value, message) {
    return this._addCheck({
      kind: "endsWith",
      value,
      ...errorUtil.errToObj(message)
    });
  }
  min(minLength, message) {
    return this._addCheck({
      kind: "min",
      value: minLength,
      ...errorUtil.errToObj(message)
    });
  }
  max(maxLength, message) {
    return this._addCheck({
      kind: "max",
      value: maxLength,
      ...errorUtil.errToObj(message)
    });
  }
  length(len, message) {
    return this._addCheck({
      kind: "length",
      value: len,
      ...errorUtil.errToObj(message)
    });
  }
  /**
   * Equivalent to `.min(1)`
   */
  nonempty(message) {
    return this.min(1, errorUtil.errToObj(message));
  }
  trim() {
    return new _ZodString2({
      ...this._def,
      checks: [...this._def.checks, { kind: "trim" }]
    });
  }
  toLowerCase() {
    return new _ZodString2({
      ...this._def,
      checks: [...this._def.checks, { kind: "toLowerCase" }]
    });
  }
  toUpperCase() {
    return new _ZodString2({
      ...this._def,
      checks: [...this._def.checks, { kind: "toUpperCase" }]
    });
  }
  get isDatetime() {
    return !!this._def.checks.find((ch) => ch.kind === "datetime");
  }
  get isDate() {
    return !!this._def.checks.find((ch) => ch.kind === "date");
  }
  get isTime() {
    return !!this._def.checks.find((ch) => ch.kind === "time");
  }
  get isDuration() {
    return !!this._def.checks.find((ch) => ch.kind === "duration");
  }
  get isEmail() {
    return !!this._def.checks.find((ch) => ch.kind === "email");
  }
  get isURL() {
    return !!this._def.checks.find((ch) => ch.kind === "url");
  }
  get isEmoji() {
    return !!this._def.checks.find((ch) => ch.kind === "emoji");
  }
  get isUUID() {
    return !!this._def.checks.find((ch) => ch.kind === "uuid");
  }
  get isNANOID() {
    return !!this._def.checks.find((ch) => ch.kind === "nanoid");
  }
  get isCUID() {
    return !!this._def.checks.find((ch) => ch.kind === "cuid");
  }
  get isCUID2() {
    return !!this._def.checks.find((ch) => ch.kind === "cuid2");
  }
  get isULID() {
    return !!this._def.checks.find((ch) => ch.kind === "ulid");
  }
  get isIP() {
    return !!this._def.checks.find((ch) => ch.kind === "ip");
  }
  get isCIDR() {
    return !!this._def.checks.find((ch) => ch.kind === "cidr");
  }
  get isBase64() {
    return !!this._def.checks.find((ch) => ch.kind === "base64");
  }
  get isBase64url() {
    return !!this._def.checks.find((ch) => ch.kind === "base64url");
  }
  get minLength() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxLength() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
};
ZodString.create = (params) => {
  return new ZodString({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodString,
    coerce: params?.coerce ?? false,
    ...processCreateParams(params)
  });
};
function floatSafeRemainder(val, step) {
  const valDecCount = (val.toString().split(".")[1] || "").length;
  const stepDecCount = (step.toString().split(".")[1] || "").length;
  const decCount = valDecCount > stepDecCount ? valDecCount : stepDecCount;
  const valInt = Number.parseInt(val.toFixed(decCount).replace(".", ""));
  const stepInt = Number.parseInt(step.toFixed(decCount).replace(".", ""));
  return valInt % stepInt / 10 ** decCount;
}
var ZodNumber = class _ZodNumber extends ZodType {
  constructor() {
    super(...arguments);
    this.min = this.gte;
    this.max = this.lte;
    this.step = this.multipleOf;
  }
  _parse(input) {
    if (this._def.coerce) {
      input.data = Number(input.data);
    }
    const parsedType2 = this._getType(input);
    if (parsedType2 !== ZodParsedType.number) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.number,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    let ctx = void 0;
    const status = new ParseStatus();
    for (const check2 of this._def.checks) {
      if (check2.kind === "int") {
        if (!util.isInteger(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: "integer",
            received: "float",
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "min") {
        const tooSmall = check2.inclusive ? input.data < check2.value : input.data <= check2.value;
        if (tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: check2.value,
            type: "number",
            inclusive: check2.inclusive,
            exact: false,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "max") {
        const tooBig = check2.inclusive ? input.data > check2.value : input.data >= check2.value;
        if (tooBig) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: check2.value,
            type: "number",
            inclusive: check2.inclusive,
            exact: false,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "multipleOf") {
        if (floatSafeRemainder(input.data, check2.value) !== 0) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_multiple_of,
            multipleOf: check2.value,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "finite") {
        if (!Number.isFinite(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_finite,
            message: check2.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check2);
      }
    }
    return { status: status.value, value: input.data };
  }
  gte(value, message) {
    return this.setLimit("min", value, true, errorUtil.toString(message));
  }
  gt(value, message) {
    return this.setLimit("min", value, false, errorUtil.toString(message));
  }
  lte(value, message) {
    return this.setLimit("max", value, true, errorUtil.toString(message));
  }
  lt(value, message) {
    return this.setLimit("max", value, false, errorUtil.toString(message));
  }
  setLimit(kind, value, inclusive, message) {
    return new _ZodNumber({
      ...this._def,
      checks: [
        ...this._def.checks,
        {
          kind,
          value,
          inclusive,
          message: errorUtil.toString(message)
        }
      ]
    });
  }
  _addCheck(check2) {
    return new _ZodNumber({
      ...this._def,
      checks: [...this._def.checks, check2]
    });
  }
  int(message) {
    return this._addCheck({
      kind: "int",
      message: errorUtil.toString(message)
    });
  }
  positive(message) {
    return this._addCheck({
      kind: "min",
      value: 0,
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  negative(message) {
    return this._addCheck({
      kind: "max",
      value: 0,
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  nonpositive(message) {
    return this._addCheck({
      kind: "max",
      value: 0,
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  nonnegative(message) {
    return this._addCheck({
      kind: "min",
      value: 0,
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  multipleOf(value, message) {
    return this._addCheck({
      kind: "multipleOf",
      value,
      message: errorUtil.toString(message)
    });
  }
  finite(message) {
    return this._addCheck({
      kind: "finite",
      message: errorUtil.toString(message)
    });
  }
  safe(message) {
    return this._addCheck({
      kind: "min",
      inclusive: true,
      value: Number.MIN_SAFE_INTEGER,
      message: errorUtil.toString(message)
    })._addCheck({
      kind: "max",
      inclusive: true,
      value: Number.MAX_SAFE_INTEGER,
      message: errorUtil.toString(message)
    });
  }
  get minValue() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxValue() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
  get isInt() {
    return !!this._def.checks.find((ch) => ch.kind === "int" || ch.kind === "multipleOf" && util.isInteger(ch.value));
  }
  get isFinite() {
    let max = null;
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "finite" || ch.kind === "int" || ch.kind === "multipleOf") {
        return true;
      } else if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      } else if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return Number.isFinite(min) && Number.isFinite(max);
  }
};
ZodNumber.create = (params) => {
  return new ZodNumber({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodNumber,
    coerce: params?.coerce || false,
    ...processCreateParams(params)
  });
};
var ZodBigInt = class _ZodBigInt extends ZodType {
  constructor() {
    super(...arguments);
    this.min = this.gte;
    this.max = this.lte;
  }
  _parse(input) {
    if (this._def.coerce) {
      try {
        input.data = BigInt(input.data);
      } catch {
        return this._getInvalidInput(input);
      }
    }
    const parsedType2 = this._getType(input);
    if (parsedType2 !== ZodParsedType.bigint) {
      return this._getInvalidInput(input);
    }
    let ctx = void 0;
    const status = new ParseStatus();
    for (const check2 of this._def.checks) {
      if (check2.kind === "min") {
        const tooSmall = check2.inclusive ? input.data < check2.value : input.data <= check2.value;
        if (tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            type: "bigint",
            minimum: check2.value,
            inclusive: check2.inclusive,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "max") {
        const tooBig = check2.inclusive ? input.data > check2.value : input.data >= check2.value;
        if (tooBig) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            type: "bigint",
            maximum: check2.value,
            inclusive: check2.inclusive,
            message: check2.message
          });
          status.dirty();
        }
      } else if (check2.kind === "multipleOf") {
        if (input.data % check2.value !== BigInt(0)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_multiple_of,
            multipleOf: check2.value,
            message: check2.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check2);
      }
    }
    return { status: status.value, value: input.data };
  }
  _getInvalidInput(input) {
    const ctx = this._getOrReturnCtx(input);
    addIssueToContext(ctx, {
      code: ZodIssueCode.invalid_type,
      expected: ZodParsedType.bigint,
      received: ctx.parsedType
    });
    return INVALID;
  }
  gte(value, message) {
    return this.setLimit("min", value, true, errorUtil.toString(message));
  }
  gt(value, message) {
    return this.setLimit("min", value, false, errorUtil.toString(message));
  }
  lte(value, message) {
    return this.setLimit("max", value, true, errorUtil.toString(message));
  }
  lt(value, message) {
    return this.setLimit("max", value, false, errorUtil.toString(message));
  }
  setLimit(kind, value, inclusive, message) {
    return new _ZodBigInt({
      ...this._def,
      checks: [
        ...this._def.checks,
        {
          kind,
          value,
          inclusive,
          message: errorUtil.toString(message)
        }
      ]
    });
  }
  _addCheck(check2) {
    return new _ZodBigInt({
      ...this._def,
      checks: [...this._def.checks, check2]
    });
  }
  positive(message) {
    return this._addCheck({
      kind: "min",
      value: BigInt(0),
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  negative(message) {
    return this._addCheck({
      kind: "max",
      value: BigInt(0),
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  nonpositive(message) {
    return this._addCheck({
      kind: "max",
      value: BigInt(0),
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  nonnegative(message) {
    return this._addCheck({
      kind: "min",
      value: BigInt(0),
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  multipleOf(value, message) {
    return this._addCheck({
      kind: "multipleOf",
      value,
      message: errorUtil.toString(message)
    });
  }
  get minValue() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxValue() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
};
ZodBigInt.create = (params) => {
  return new ZodBigInt({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodBigInt,
    coerce: params?.coerce ?? false,
    ...processCreateParams(params)
  });
};
var ZodBoolean = class extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = Boolean(input.data);
    }
    const parsedType2 = this._getType(input);
    if (parsedType2 !== ZodParsedType.boolean) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.boolean,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodBoolean.create = (params) => {
  return new ZodBoolean({
    typeName: ZodFirstPartyTypeKind.ZodBoolean,
    coerce: params?.coerce || false,
    ...processCreateParams(params)
  });
};
var ZodDate = class _ZodDate extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = new Date(input.data);
    }
    const parsedType2 = this._getType(input);
    if (parsedType2 !== ZodParsedType.date) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.date,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    if (Number.isNaN(input.data.getTime())) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_date
      });
      return INVALID;
    }
    const status = new ParseStatus();
    let ctx = void 0;
    for (const check2 of this._def.checks) {
      if (check2.kind === "min") {
        if (input.data.getTime() < check2.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            message: check2.message,
            inclusive: true,
            exact: false,
            minimum: check2.value,
            type: "date"
          });
          status.dirty();
        }
      } else if (check2.kind === "max") {
        if (input.data.getTime() > check2.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            message: check2.message,
            inclusive: true,
            exact: false,
            maximum: check2.value,
            type: "date"
          });
          status.dirty();
        }
      } else {
        util.assertNever(check2);
      }
    }
    return {
      status: status.value,
      value: new Date(input.data.getTime())
    };
  }
  _addCheck(check2) {
    return new _ZodDate({
      ...this._def,
      checks: [...this._def.checks, check2]
    });
  }
  min(minDate, message) {
    return this._addCheck({
      kind: "min",
      value: minDate.getTime(),
      message: errorUtil.toString(message)
    });
  }
  max(maxDate, message) {
    return this._addCheck({
      kind: "max",
      value: maxDate.getTime(),
      message: errorUtil.toString(message)
    });
  }
  get minDate() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min != null ? new Date(min) : null;
  }
  get maxDate() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max != null ? new Date(max) : null;
  }
};
ZodDate.create = (params) => {
  return new ZodDate({
    checks: [],
    coerce: params?.coerce || false,
    typeName: ZodFirstPartyTypeKind.ZodDate,
    ...processCreateParams(params)
  });
};
var ZodSymbol = class extends ZodType {
  _parse(input) {
    const parsedType2 = this._getType(input);
    if (parsedType2 !== ZodParsedType.symbol) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.symbol,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodSymbol.create = (params) => {
  return new ZodSymbol({
    typeName: ZodFirstPartyTypeKind.ZodSymbol,
    ...processCreateParams(params)
  });
};
var ZodUndefined = class extends ZodType {
  _parse(input) {
    const parsedType2 = this._getType(input);
    if (parsedType2 !== ZodParsedType.undefined) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.undefined,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodUndefined.create = (params) => {
  return new ZodUndefined({
    typeName: ZodFirstPartyTypeKind.ZodUndefined,
    ...processCreateParams(params)
  });
};
var ZodNull = class extends ZodType {
  _parse(input) {
    const parsedType2 = this._getType(input);
    if (parsedType2 !== ZodParsedType.null) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.null,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodNull.create = (params) => {
  return new ZodNull({
    typeName: ZodFirstPartyTypeKind.ZodNull,
    ...processCreateParams(params)
  });
};
var ZodAny = class extends ZodType {
  constructor() {
    super(...arguments);
    this._any = true;
  }
  _parse(input) {
    return OK(input.data);
  }
};
ZodAny.create = (params) => {
  return new ZodAny({
    typeName: ZodFirstPartyTypeKind.ZodAny,
    ...processCreateParams(params)
  });
};
var ZodUnknown = class extends ZodType {
  constructor() {
    super(...arguments);
    this._unknown = true;
  }
  _parse(input) {
    return OK(input.data);
  }
};
ZodUnknown.create = (params) => {
  return new ZodUnknown({
    typeName: ZodFirstPartyTypeKind.ZodUnknown,
    ...processCreateParams(params)
  });
};
var ZodNever = class extends ZodType {
  _parse(input) {
    const ctx = this._getOrReturnCtx(input);
    addIssueToContext(ctx, {
      code: ZodIssueCode.invalid_type,
      expected: ZodParsedType.never,
      received: ctx.parsedType
    });
    return INVALID;
  }
};
ZodNever.create = (params) => {
  return new ZodNever({
    typeName: ZodFirstPartyTypeKind.ZodNever,
    ...processCreateParams(params)
  });
};
var ZodVoid = class extends ZodType {
  _parse(input) {
    const parsedType2 = this._getType(input);
    if (parsedType2 !== ZodParsedType.undefined) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.void,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodVoid.create = (params) => {
  return new ZodVoid({
    typeName: ZodFirstPartyTypeKind.ZodVoid,
    ...processCreateParams(params)
  });
};
var ZodArray = class _ZodArray extends ZodType {
  _parse(input) {
    const { ctx, status } = this._processInputParams(input);
    const def = this._def;
    if (ctx.parsedType !== ZodParsedType.array) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.array,
        received: ctx.parsedType
      });
      return INVALID;
    }
    if (def.exactLength !== null) {
      const tooBig = ctx.data.length > def.exactLength.value;
      const tooSmall = ctx.data.length < def.exactLength.value;
      if (tooBig || tooSmall) {
        addIssueToContext(ctx, {
          code: tooBig ? ZodIssueCode.too_big : ZodIssueCode.too_small,
          minimum: tooSmall ? def.exactLength.value : void 0,
          maximum: tooBig ? def.exactLength.value : void 0,
          type: "array",
          inclusive: true,
          exact: true,
          message: def.exactLength.message
        });
        status.dirty();
      }
    }
    if (def.minLength !== null) {
      if (ctx.data.length < def.minLength.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_small,
          minimum: def.minLength.value,
          type: "array",
          inclusive: true,
          exact: false,
          message: def.minLength.message
        });
        status.dirty();
      }
    }
    if (def.maxLength !== null) {
      if (ctx.data.length > def.maxLength.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_big,
          maximum: def.maxLength.value,
          type: "array",
          inclusive: true,
          exact: false,
          message: def.maxLength.message
        });
        status.dirty();
      }
    }
    if (ctx.common.async) {
      return Promise.all([...ctx.data].map((item, i) => {
        return def.type._parseAsync(new ParseInputLazyPath(ctx, item, ctx.path, i));
      })).then((result2) => {
        return ParseStatus.mergeArray(status, result2);
      });
    }
    const result = [...ctx.data].map((item, i) => {
      return def.type._parseSync(new ParseInputLazyPath(ctx, item, ctx.path, i));
    });
    return ParseStatus.mergeArray(status, result);
  }
  get element() {
    return this._def.type;
  }
  min(minLength, message) {
    return new _ZodArray({
      ...this._def,
      minLength: { value: minLength, message: errorUtil.toString(message) }
    });
  }
  max(maxLength, message) {
    return new _ZodArray({
      ...this._def,
      maxLength: { value: maxLength, message: errorUtil.toString(message) }
    });
  }
  length(len, message) {
    return new _ZodArray({
      ...this._def,
      exactLength: { value: len, message: errorUtil.toString(message) }
    });
  }
  nonempty(message) {
    return this.min(1, message);
  }
};
ZodArray.create = (schema, params) => {
  return new ZodArray({
    type: schema,
    minLength: null,
    maxLength: null,
    exactLength: null,
    typeName: ZodFirstPartyTypeKind.ZodArray,
    ...processCreateParams(params)
  });
};
function deepPartialify(schema) {
  if (schema instanceof ZodObject) {
    const newShape = {};
    for (const key in schema.shape) {
      const fieldSchema = schema.shape[key];
      newShape[key] = ZodOptional.create(deepPartialify(fieldSchema));
    }
    return new ZodObject({
      ...schema._def,
      shape: () => newShape
    });
  } else if (schema instanceof ZodArray) {
    return new ZodArray({
      ...schema._def,
      type: deepPartialify(schema.element)
    });
  } else if (schema instanceof ZodOptional) {
    return ZodOptional.create(deepPartialify(schema.unwrap()));
  } else if (schema instanceof ZodNullable) {
    return ZodNullable.create(deepPartialify(schema.unwrap()));
  } else if (schema instanceof ZodTuple) {
    return ZodTuple.create(schema.items.map((item) => deepPartialify(item)));
  } else {
    return schema;
  }
}
var ZodObject = class _ZodObject extends ZodType {
  constructor() {
    super(...arguments);
    this._cached = null;
    this.nonstrict = this.passthrough;
    this.augment = this.extend;
  }
  _getCached() {
    if (this._cached !== null)
      return this._cached;
    const shape = this._def.shape();
    const keys = util.objectKeys(shape);
    this._cached = { shape, keys };
    return this._cached;
  }
  _parse(input) {
    const parsedType2 = this._getType(input);
    if (parsedType2 !== ZodParsedType.object) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    const { status, ctx } = this._processInputParams(input);
    const { shape, keys: shapeKeys } = this._getCached();
    const extraKeys = [];
    if (!(this._def.catchall instanceof ZodNever && this._def.unknownKeys === "strip")) {
      for (const key in ctx.data) {
        if (!shapeKeys.includes(key)) {
          extraKeys.push(key);
        }
      }
    }
    const pairs = [];
    for (const key of shapeKeys) {
      const keyValidator = shape[key];
      const value = ctx.data[key];
      pairs.push({
        key: { status: "valid", value: key },
        value: keyValidator._parse(new ParseInputLazyPath(ctx, value, ctx.path, key)),
        alwaysSet: key in ctx.data
      });
    }
    if (this._def.catchall instanceof ZodNever) {
      const unknownKeys = this._def.unknownKeys;
      if (unknownKeys === "passthrough") {
        for (const key of extraKeys) {
          pairs.push({
            key: { status: "valid", value: key },
            value: { status: "valid", value: ctx.data[key] }
          });
        }
      } else if (unknownKeys === "strict") {
        if (extraKeys.length > 0) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.unrecognized_keys,
            keys: extraKeys
          });
          status.dirty();
        }
      } else if (unknownKeys === "strip") {
      } else {
        throw new Error(`Internal ZodObject error: invalid unknownKeys value.`);
      }
    } else {
      const catchall = this._def.catchall;
      for (const key of extraKeys) {
        const value = ctx.data[key];
        pairs.push({
          key: { status: "valid", value: key },
          value: catchall._parse(
            new ParseInputLazyPath(ctx, value, ctx.path, key)
            //, ctx.child(key), value, getParsedType(value)
          ),
          alwaysSet: key in ctx.data
        });
      }
    }
    if (ctx.common.async) {
      return Promise.resolve().then(async () => {
        const syncPairs = [];
        for (const pair of pairs) {
          const key = await pair.key;
          const value = await pair.value;
          syncPairs.push({
            key,
            value,
            alwaysSet: pair.alwaysSet
          });
        }
        return syncPairs;
      }).then((syncPairs) => {
        return ParseStatus.mergeObjectSync(status, syncPairs);
      });
    } else {
      return ParseStatus.mergeObjectSync(status, pairs);
    }
  }
  get shape() {
    return this._def.shape();
  }
  strict(message) {
    errorUtil.errToObj;
    return new _ZodObject({
      ...this._def,
      unknownKeys: "strict",
      ...message !== void 0 ? {
        errorMap: (issue2, ctx) => {
          const defaultError = this._def.errorMap?.(issue2, ctx).message ?? ctx.defaultError;
          if (issue2.code === "unrecognized_keys")
            return {
              message: errorUtil.errToObj(message).message ?? defaultError
            };
          return {
            message: defaultError
          };
        }
      } : {}
    });
  }
  strip() {
    return new _ZodObject({
      ...this._def,
      unknownKeys: "strip"
    });
  }
  passthrough() {
    return new _ZodObject({
      ...this._def,
      unknownKeys: "passthrough"
    });
  }
  // const AugmentFactory =
  //   <Def extends ZodObjectDef>(def: Def) =>
  //   <Augmentation extends ZodRawShape>(
  //     augmentation: Augmentation
  //   ): ZodObject<
  //     extendShape<ReturnType<Def["shape"]>, Augmentation>,
  //     Def["unknownKeys"],
  //     Def["catchall"]
  //   > => {
  //     return new ZodObject({
  //       ...def,
  //       shape: () => ({
  //         ...def.shape(),
  //         ...augmentation,
  //       }),
  //     }) as any;
  //   };
  extend(augmentation) {
    return new _ZodObject({
      ...this._def,
      shape: () => ({
        ...this._def.shape(),
        ...augmentation
      })
    });
  }
  /**
   * Prior to zod@1.0.12 there was a bug in the
   * inferred type of merged objects. Please
   * upgrade if you are experiencing issues.
   */
  merge(merging) {
    const merged = new _ZodObject({
      unknownKeys: merging._def.unknownKeys,
      catchall: merging._def.catchall,
      shape: () => ({
        ...this._def.shape(),
        ...merging._def.shape()
      }),
      typeName: ZodFirstPartyTypeKind.ZodObject
    });
    return merged;
  }
  // merge<
  //   Incoming extends AnyZodObject,
  //   Augmentation extends Incoming["shape"],
  //   NewOutput extends {
  //     [k in keyof Augmentation | keyof Output]: k extends keyof Augmentation
  //       ? Augmentation[k]["_output"]
  //       : k extends keyof Output
  //       ? Output[k]
  //       : never;
  //   },
  //   NewInput extends {
  //     [k in keyof Augmentation | keyof Input]: k extends keyof Augmentation
  //       ? Augmentation[k]["_input"]
  //       : k extends keyof Input
  //       ? Input[k]
  //       : never;
  //   }
  // >(
  //   merging: Incoming
  // ): ZodObject<
  //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
  //   Incoming["_def"]["unknownKeys"],
  //   Incoming["_def"]["catchall"],
  //   NewOutput,
  //   NewInput
  // > {
  //   const merged: any = new ZodObject({
  //     unknownKeys: merging._def.unknownKeys,
  //     catchall: merging._def.catchall,
  //     shape: () =>
  //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
  //     typeName: ZodFirstPartyTypeKind.ZodObject,
  //   }) as any;
  //   return merged;
  // }
  setKey(key, schema) {
    return this.augment({ [key]: schema });
  }
  // merge<Incoming extends AnyZodObject>(
  //   merging: Incoming
  // ): //ZodObject<T & Incoming["_shape"], UnknownKeys, Catchall> = (merging) => {
  // ZodObject<
  //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
  //   Incoming["_def"]["unknownKeys"],
  //   Incoming["_def"]["catchall"]
  // > {
  //   // const mergedShape = objectUtil.mergeShapes(
  //   //   this._def.shape(),
  //   //   merging._def.shape()
  //   // );
  //   const merged: any = new ZodObject({
  //     unknownKeys: merging._def.unknownKeys,
  //     catchall: merging._def.catchall,
  //     shape: () =>
  //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
  //     typeName: ZodFirstPartyTypeKind.ZodObject,
  //   }) as any;
  //   return merged;
  // }
  catchall(index) {
    return new _ZodObject({
      ...this._def,
      catchall: index
    });
  }
  pick(mask) {
    const shape = {};
    for (const key of util.objectKeys(mask)) {
      if (mask[key] && this.shape[key]) {
        shape[key] = this.shape[key];
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => shape
    });
  }
  omit(mask) {
    const shape = {};
    for (const key of util.objectKeys(this.shape)) {
      if (!mask[key]) {
        shape[key] = this.shape[key];
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => shape
    });
  }
  /**
   * @deprecated
   */
  deepPartial() {
    return deepPartialify(this);
  }
  partial(mask) {
    const newShape = {};
    for (const key of util.objectKeys(this.shape)) {
      const fieldSchema = this.shape[key];
      if (mask && !mask[key]) {
        newShape[key] = fieldSchema;
      } else {
        newShape[key] = fieldSchema.optional();
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => newShape
    });
  }
  required(mask) {
    const newShape = {};
    for (const key of util.objectKeys(this.shape)) {
      if (mask && !mask[key]) {
        newShape[key] = this.shape[key];
      } else {
        const fieldSchema = this.shape[key];
        let newField = fieldSchema;
        while (newField instanceof ZodOptional) {
          newField = newField._def.innerType;
        }
        newShape[key] = newField;
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => newShape
    });
  }
  keyof() {
    return createZodEnum(util.objectKeys(this.shape));
  }
};
ZodObject.create = (shape, params) => {
  return new ZodObject({
    shape: () => shape,
    unknownKeys: "strip",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
ZodObject.strictCreate = (shape, params) => {
  return new ZodObject({
    shape: () => shape,
    unknownKeys: "strict",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
ZodObject.lazycreate = (shape, params) => {
  return new ZodObject({
    shape,
    unknownKeys: "strip",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
var ZodUnion = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const options = this._def.options;
    function handleResults(results) {
      for (const result of results) {
        if (result.result.status === "valid") {
          return result.result;
        }
      }
      for (const result of results) {
        if (result.result.status === "dirty") {
          ctx.common.issues.push(...result.ctx.common.issues);
          return result.result;
        }
      }
      const unionErrors = results.map((result) => new ZodError(result.ctx.common.issues));
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union,
        unionErrors
      });
      return INVALID;
    }
    if (ctx.common.async) {
      return Promise.all(options.map(async (option) => {
        const childCtx = {
          ...ctx,
          common: {
            ...ctx.common,
            issues: []
          },
          parent: null
        };
        return {
          result: await option._parseAsync({
            data: ctx.data,
            path: ctx.path,
            parent: childCtx
          }),
          ctx: childCtx
        };
      })).then(handleResults);
    } else {
      let dirty = void 0;
      const issues = [];
      for (const option of options) {
        const childCtx = {
          ...ctx,
          common: {
            ...ctx.common,
            issues: []
          },
          parent: null
        };
        const result = option._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: childCtx
        });
        if (result.status === "valid") {
          return result;
        } else if (result.status === "dirty" && !dirty) {
          dirty = { result, ctx: childCtx };
        }
        if (childCtx.common.issues.length) {
          issues.push(childCtx.common.issues);
        }
      }
      if (dirty) {
        ctx.common.issues.push(...dirty.ctx.common.issues);
        return dirty.result;
      }
      const unionErrors = issues.map((issues2) => new ZodError(issues2));
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union,
        unionErrors
      });
      return INVALID;
    }
  }
  get options() {
    return this._def.options;
  }
};
ZodUnion.create = (types, params) => {
  return new ZodUnion({
    options: types,
    typeName: ZodFirstPartyTypeKind.ZodUnion,
    ...processCreateParams(params)
  });
};
var getDiscriminator = (type) => {
  if (type instanceof ZodLazy) {
    return getDiscriminator(type.schema);
  } else if (type instanceof ZodEffects) {
    return getDiscriminator(type.innerType());
  } else if (type instanceof ZodLiteral) {
    return [type.value];
  } else if (type instanceof ZodEnum) {
    return type.options;
  } else if (type instanceof ZodNativeEnum) {
    return util.objectValues(type.enum);
  } else if (type instanceof ZodDefault) {
    return getDiscriminator(type._def.innerType);
  } else if (type instanceof ZodUndefined) {
    return [void 0];
  } else if (type instanceof ZodNull) {
    return [null];
  } else if (type instanceof ZodOptional) {
    return [void 0, ...getDiscriminator(type.unwrap())];
  } else if (type instanceof ZodNullable) {
    return [null, ...getDiscriminator(type.unwrap())];
  } else if (type instanceof ZodBranded) {
    return getDiscriminator(type.unwrap());
  } else if (type instanceof ZodReadonly) {
    return getDiscriminator(type.unwrap());
  } else if (type instanceof ZodCatch) {
    return getDiscriminator(type._def.innerType);
  } else {
    return [];
  }
};
var ZodDiscriminatedUnion = class _ZodDiscriminatedUnion extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.object) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const discriminator = this.discriminator;
    const discriminatorValue = ctx.data[discriminator];
    const option = this.optionsMap.get(discriminatorValue);
    if (!option) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union_discriminator,
        options: Array.from(this.optionsMap.keys()),
        path: [discriminator]
      });
      return INVALID;
    }
    if (ctx.common.async) {
      return option._parseAsync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
    } else {
      return option._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
    }
  }
  get discriminator() {
    return this._def.discriminator;
  }
  get options() {
    return this._def.options;
  }
  get optionsMap() {
    return this._def.optionsMap;
  }
  /**
   * The constructor of the discriminated union schema. Its behaviour is very similar to that of the normal z.union() constructor.
   * However, it only allows a union of objects, all of which need to share a discriminator property. This property must
   * have a different value for each object in the union.
   * @param discriminator the name of the discriminator property
   * @param types an array of object schemas
   * @param params
   */
  static create(discriminator, options, params) {
    const optionsMap = /* @__PURE__ */ new Map();
    for (const type of options) {
      const discriminatorValues = getDiscriminator(type.shape[discriminator]);
      if (!discriminatorValues.length) {
        throw new Error(`A discriminator value for key \`${discriminator}\` could not be extracted from all schema options`);
      }
      for (const value of discriminatorValues) {
        if (optionsMap.has(value)) {
          throw new Error(`Discriminator property ${String(discriminator)} has duplicate value ${String(value)}`);
        }
        optionsMap.set(value, type);
      }
    }
    return new _ZodDiscriminatedUnion({
      typeName: ZodFirstPartyTypeKind.ZodDiscriminatedUnion,
      discriminator,
      options,
      optionsMap,
      ...processCreateParams(params)
    });
  }
};
function mergeValues(a, b) {
  const aType = getParsedType(a);
  const bType = getParsedType(b);
  if (a === b) {
    return { valid: true, data: a };
  } else if (aType === ZodParsedType.object && bType === ZodParsedType.object) {
    const bKeys = util.objectKeys(b);
    const sharedKeys = util.objectKeys(a).filter((key) => bKeys.indexOf(key) !== -1);
    const newObj = { ...a, ...b };
    for (const key of sharedKeys) {
      const sharedValue = mergeValues(a[key], b[key]);
      if (!sharedValue.valid) {
        return { valid: false };
      }
      newObj[key] = sharedValue.data;
    }
    return { valid: true, data: newObj };
  } else if (aType === ZodParsedType.array && bType === ZodParsedType.array) {
    if (a.length !== b.length) {
      return { valid: false };
    }
    const newArray = [];
    for (let index = 0; index < a.length; index++) {
      const itemA = a[index];
      const itemB = b[index];
      const sharedValue = mergeValues(itemA, itemB);
      if (!sharedValue.valid) {
        return { valid: false };
      }
      newArray.push(sharedValue.data);
    }
    return { valid: true, data: newArray };
  } else if (aType === ZodParsedType.date && bType === ZodParsedType.date && +a === +b) {
    return { valid: true, data: a };
  } else {
    return { valid: false };
  }
}
var ZodIntersection = class extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    const handleParsed = (parsedLeft, parsedRight) => {
      if (isAborted(parsedLeft) || isAborted(parsedRight)) {
        return INVALID;
      }
      const merged = mergeValues(parsedLeft.value, parsedRight.value);
      if (!merged.valid) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_intersection_types
        });
        return INVALID;
      }
      if (isDirty(parsedLeft) || isDirty(parsedRight)) {
        status.dirty();
      }
      return { status: status.value, value: merged.data };
    };
    if (ctx.common.async) {
      return Promise.all([
        this._def.left._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        }),
        this._def.right._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        })
      ]).then(([left, right]) => handleParsed(left, right));
    } else {
      return handleParsed(this._def.left._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      }), this._def.right._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      }));
    }
  }
};
ZodIntersection.create = (left, right, params) => {
  return new ZodIntersection({
    left,
    right,
    typeName: ZodFirstPartyTypeKind.ZodIntersection,
    ...processCreateParams(params)
  });
};
var ZodTuple = class _ZodTuple extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.array) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.array,
        received: ctx.parsedType
      });
      return INVALID;
    }
    if (ctx.data.length < this._def.items.length) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.too_small,
        minimum: this._def.items.length,
        inclusive: true,
        exact: false,
        type: "array"
      });
      return INVALID;
    }
    const rest = this._def.rest;
    if (!rest && ctx.data.length > this._def.items.length) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.too_big,
        maximum: this._def.items.length,
        inclusive: true,
        exact: false,
        type: "array"
      });
      status.dirty();
    }
    const items = [...ctx.data].map((item, itemIndex) => {
      const schema = this._def.items[itemIndex] || this._def.rest;
      if (!schema)
        return null;
      return schema._parse(new ParseInputLazyPath(ctx, item, ctx.path, itemIndex));
    }).filter((x) => !!x);
    if (ctx.common.async) {
      return Promise.all(items).then((results) => {
        return ParseStatus.mergeArray(status, results);
      });
    } else {
      return ParseStatus.mergeArray(status, items);
    }
  }
  get items() {
    return this._def.items;
  }
  rest(rest) {
    return new _ZodTuple({
      ...this._def,
      rest
    });
  }
};
ZodTuple.create = (schemas, params) => {
  if (!Array.isArray(schemas)) {
    throw new Error("You must pass an array of schemas to z.tuple([ ... ])");
  }
  return new ZodTuple({
    items: schemas,
    typeName: ZodFirstPartyTypeKind.ZodTuple,
    rest: null,
    ...processCreateParams(params)
  });
};
var ZodRecord = class _ZodRecord extends ZodType {
  get keySchema() {
    return this._def.keyType;
  }
  get valueSchema() {
    return this._def.valueType;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.object) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const pairs = [];
    const keyType = this._def.keyType;
    const valueType = this._def.valueType;
    for (const key in ctx.data) {
      pairs.push({
        key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, key)),
        value: valueType._parse(new ParseInputLazyPath(ctx, ctx.data[key], ctx.path, key)),
        alwaysSet: key in ctx.data
      });
    }
    if (ctx.common.async) {
      return ParseStatus.mergeObjectAsync(status, pairs);
    } else {
      return ParseStatus.mergeObjectSync(status, pairs);
    }
  }
  get element() {
    return this._def.valueType;
  }
  static create(first, second, third) {
    if (second instanceof ZodType) {
      return new _ZodRecord({
        keyType: first,
        valueType: second,
        typeName: ZodFirstPartyTypeKind.ZodRecord,
        ...processCreateParams(third)
      });
    }
    return new _ZodRecord({
      keyType: ZodString.create(),
      valueType: first,
      typeName: ZodFirstPartyTypeKind.ZodRecord,
      ...processCreateParams(second)
    });
  }
};
var ZodMap = class extends ZodType {
  get keySchema() {
    return this._def.keyType;
  }
  get valueSchema() {
    return this._def.valueType;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.map) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.map,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const keyType = this._def.keyType;
    const valueType = this._def.valueType;
    const pairs = [...ctx.data.entries()].map(([key, value], index) => {
      return {
        key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, [index, "key"])),
        value: valueType._parse(new ParseInputLazyPath(ctx, value, ctx.path, [index, "value"]))
      };
    });
    if (ctx.common.async) {
      const finalMap = /* @__PURE__ */ new Map();
      return Promise.resolve().then(async () => {
        for (const pair of pairs) {
          const key = await pair.key;
          const value = await pair.value;
          if (key.status === "aborted" || value.status === "aborted") {
            return INVALID;
          }
          if (key.status === "dirty" || value.status === "dirty") {
            status.dirty();
          }
          finalMap.set(key.value, value.value);
        }
        return { status: status.value, value: finalMap };
      });
    } else {
      const finalMap = /* @__PURE__ */ new Map();
      for (const pair of pairs) {
        const key = pair.key;
        const value = pair.value;
        if (key.status === "aborted" || value.status === "aborted") {
          return INVALID;
        }
        if (key.status === "dirty" || value.status === "dirty") {
          status.dirty();
        }
        finalMap.set(key.value, value.value);
      }
      return { status: status.value, value: finalMap };
    }
  }
};
ZodMap.create = (keyType, valueType, params) => {
  return new ZodMap({
    valueType,
    keyType,
    typeName: ZodFirstPartyTypeKind.ZodMap,
    ...processCreateParams(params)
  });
};
var ZodSet = class _ZodSet extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.set) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.set,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const def = this._def;
    if (def.minSize !== null) {
      if (ctx.data.size < def.minSize.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_small,
          minimum: def.minSize.value,
          type: "set",
          inclusive: true,
          exact: false,
          message: def.minSize.message
        });
        status.dirty();
      }
    }
    if (def.maxSize !== null) {
      if (ctx.data.size > def.maxSize.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_big,
          maximum: def.maxSize.value,
          type: "set",
          inclusive: true,
          exact: false,
          message: def.maxSize.message
        });
        status.dirty();
      }
    }
    const valueType = this._def.valueType;
    function finalizeSet(elements2) {
      const parsedSet = /* @__PURE__ */ new Set();
      for (const element of elements2) {
        if (element.status === "aborted")
          return INVALID;
        if (element.status === "dirty")
          status.dirty();
        parsedSet.add(element.value);
      }
      return { status: status.value, value: parsedSet };
    }
    const elements = [...ctx.data.values()].map((item, i) => valueType._parse(new ParseInputLazyPath(ctx, item, ctx.path, i)));
    if (ctx.common.async) {
      return Promise.all(elements).then((elements2) => finalizeSet(elements2));
    } else {
      return finalizeSet(elements);
    }
  }
  min(minSize, message) {
    return new _ZodSet({
      ...this._def,
      minSize: { value: minSize, message: errorUtil.toString(message) }
    });
  }
  max(maxSize, message) {
    return new _ZodSet({
      ...this._def,
      maxSize: { value: maxSize, message: errorUtil.toString(message) }
    });
  }
  size(size, message) {
    return this.min(size, message).max(size, message);
  }
  nonempty(message) {
    return this.min(1, message);
  }
};
ZodSet.create = (valueType, params) => {
  return new ZodSet({
    valueType,
    minSize: null,
    maxSize: null,
    typeName: ZodFirstPartyTypeKind.ZodSet,
    ...processCreateParams(params)
  });
};
var ZodFunction = class _ZodFunction extends ZodType {
  constructor() {
    super(...arguments);
    this.validate = this.implement;
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.function) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.function,
        received: ctx.parsedType
      });
      return INVALID;
    }
    function makeArgsIssue(args, error2) {
      return makeIssue({
        data: args,
        path: ctx.path,
        errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
        issueData: {
          code: ZodIssueCode.invalid_arguments,
          argumentsError: error2
        }
      });
    }
    function makeReturnsIssue(returns, error2) {
      return makeIssue({
        data: returns,
        path: ctx.path,
        errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
        issueData: {
          code: ZodIssueCode.invalid_return_type,
          returnTypeError: error2
        }
      });
    }
    const params = { errorMap: ctx.common.contextualErrorMap };
    const fn = ctx.data;
    if (this._def.returns instanceof ZodPromise) {
      const me = this;
      return OK(async function(...args) {
        const error2 = new ZodError([]);
        const parsedArgs = await me._def.args.parseAsync(args, params).catch((e) => {
          error2.addIssue(makeArgsIssue(args, e));
          throw error2;
        });
        const result = await Reflect.apply(fn, this, parsedArgs);
        const parsedReturns = await me._def.returns._def.type.parseAsync(result, params).catch((e) => {
          error2.addIssue(makeReturnsIssue(result, e));
          throw error2;
        });
        return parsedReturns;
      });
    } else {
      const me = this;
      return OK(function(...args) {
        const parsedArgs = me._def.args.safeParse(args, params);
        if (!parsedArgs.success) {
          throw new ZodError([makeArgsIssue(args, parsedArgs.error)]);
        }
        const result = Reflect.apply(fn, this, parsedArgs.data);
        const parsedReturns = me._def.returns.safeParse(result, params);
        if (!parsedReturns.success) {
          throw new ZodError([makeReturnsIssue(result, parsedReturns.error)]);
        }
        return parsedReturns.data;
      });
    }
  }
  parameters() {
    return this._def.args;
  }
  returnType() {
    return this._def.returns;
  }
  args(...items) {
    return new _ZodFunction({
      ...this._def,
      args: ZodTuple.create(items).rest(ZodUnknown.create())
    });
  }
  returns(returnType) {
    return new _ZodFunction({
      ...this._def,
      returns: returnType
    });
  }
  implement(func) {
    const validatedFunc = this.parse(func);
    return validatedFunc;
  }
  strictImplement(func) {
    const validatedFunc = this.parse(func);
    return validatedFunc;
  }
  static create(args, returns, params) {
    return new _ZodFunction({
      args: args ? args : ZodTuple.create([]).rest(ZodUnknown.create()),
      returns: returns || ZodUnknown.create(),
      typeName: ZodFirstPartyTypeKind.ZodFunction,
      ...processCreateParams(params)
    });
  }
};
var ZodLazy = class extends ZodType {
  get schema() {
    return this._def.getter();
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const lazySchema = this._def.getter();
    return lazySchema._parse({ data: ctx.data, path: ctx.path, parent: ctx });
  }
};
ZodLazy.create = (getter, params) => {
  return new ZodLazy({
    getter,
    typeName: ZodFirstPartyTypeKind.ZodLazy,
    ...processCreateParams(params)
  });
};
var ZodLiteral = class extends ZodType {
  _parse(input) {
    if (input.data !== this._def.value) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_literal,
        expected: this._def.value
      });
      return INVALID;
    }
    return { status: "valid", value: input.data };
  }
  get value() {
    return this._def.value;
  }
};
ZodLiteral.create = (value, params) => {
  return new ZodLiteral({
    value,
    typeName: ZodFirstPartyTypeKind.ZodLiteral,
    ...processCreateParams(params)
  });
};
function createZodEnum(values, params) {
  return new ZodEnum({
    values,
    typeName: ZodFirstPartyTypeKind.ZodEnum,
    ...processCreateParams(params)
  });
}
var ZodEnum = class _ZodEnum extends ZodType {
  _parse(input) {
    if (typeof input.data !== "string") {
      const ctx = this._getOrReturnCtx(input);
      const expectedValues = this._def.values;
      addIssueToContext(ctx, {
        expected: util.joinValues(expectedValues),
        received: ctx.parsedType,
        code: ZodIssueCode.invalid_type
      });
      return INVALID;
    }
    if (!this._cache) {
      this._cache = new Set(this._def.values);
    }
    if (!this._cache.has(input.data)) {
      const ctx = this._getOrReturnCtx(input);
      const expectedValues = this._def.values;
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_enum_value,
        options: expectedValues
      });
      return INVALID;
    }
    return OK(input.data);
  }
  get options() {
    return this._def.values;
  }
  get enum() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  get Values() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  get Enum() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  extract(values, newDef = this._def) {
    return _ZodEnum.create(values, {
      ...this._def,
      ...newDef
    });
  }
  exclude(values, newDef = this._def) {
    return _ZodEnum.create(this.options.filter((opt) => !values.includes(opt)), {
      ...this._def,
      ...newDef
    });
  }
};
ZodEnum.create = createZodEnum;
var ZodNativeEnum = class extends ZodType {
  _parse(input) {
    const nativeEnumValues = util.getValidEnumValues(this._def.values);
    const ctx = this._getOrReturnCtx(input);
    if (ctx.parsedType !== ZodParsedType.string && ctx.parsedType !== ZodParsedType.number) {
      const expectedValues = util.objectValues(nativeEnumValues);
      addIssueToContext(ctx, {
        expected: util.joinValues(expectedValues),
        received: ctx.parsedType,
        code: ZodIssueCode.invalid_type
      });
      return INVALID;
    }
    if (!this._cache) {
      this._cache = new Set(util.getValidEnumValues(this._def.values));
    }
    if (!this._cache.has(input.data)) {
      const expectedValues = util.objectValues(nativeEnumValues);
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_enum_value,
        options: expectedValues
      });
      return INVALID;
    }
    return OK(input.data);
  }
  get enum() {
    return this._def.values;
  }
};
ZodNativeEnum.create = (values, params) => {
  return new ZodNativeEnum({
    values,
    typeName: ZodFirstPartyTypeKind.ZodNativeEnum,
    ...processCreateParams(params)
  });
};
var ZodPromise = class extends ZodType {
  unwrap() {
    return this._def.type;
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.promise && ctx.common.async === false) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.promise,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const promisified = ctx.parsedType === ZodParsedType.promise ? ctx.data : Promise.resolve(ctx.data);
    return OK(promisified.then((data) => {
      return this._def.type.parseAsync(data, {
        path: ctx.path,
        errorMap: ctx.common.contextualErrorMap
      });
    }));
  }
};
ZodPromise.create = (schema, params) => {
  return new ZodPromise({
    type: schema,
    typeName: ZodFirstPartyTypeKind.ZodPromise,
    ...processCreateParams(params)
  });
};
var ZodEffects = class extends ZodType {
  innerType() {
    return this._def.schema;
  }
  sourceType() {
    return this._def.schema._def.typeName === ZodFirstPartyTypeKind.ZodEffects ? this._def.schema.sourceType() : this._def.schema;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    const effect = this._def.effect || null;
    const checkCtx = {
      addIssue: (arg) => {
        addIssueToContext(ctx, arg);
        if (arg.fatal) {
          status.abort();
        } else {
          status.dirty();
        }
      },
      get path() {
        return ctx.path;
      }
    };
    checkCtx.addIssue = checkCtx.addIssue.bind(checkCtx);
    if (effect.type === "preprocess") {
      const processed = effect.transform(ctx.data, checkCtx);
      if (ctx.common.async) {
        return Promise.resolve(processed).then(async (processed2) => {
          if (status.value === "aborted")
            return INVALID;
          const result = await this._def.schema._parseAsync({
            data: processed2,
            path: ctx.path,
            parent: ctx
          });
          if (result.status === "aborted")
            return INVALID;
          if (result.status === "dirty")
            return DIRTY(result.value);
          if (status.value === "dirty")
            return DIRTY(result.value);
          return result;
        });
      } else {
        if (status.value === "aborted")
          return INVALID;
        const result = this._def.schema._parseSync({
          data: processed,
          path: ctx.path,
          parent: ctx
        });
        if (result.status === "aborted")
          return INVALID;
        if (result.status === "dirty")
          return DIRTY(result.value);
        if (status.value === "dirty")
          return DIRTY(result.value);
        return result;
      }
    }
    if (effect.type === "refinement") {
      const executeRefinement = (acc) => {
        const result = effect.refinement(acc, checkCtx);
        if (ctx.common.async) {
          return Promise.resolve(result);
        }
        if (result instanceof Promise) {
          throw new Error("Async refinement encountered during synchronous parse operation. Use .parseAsync instead.");
        }
        return acc;
      };
      if (ctx.common.async === false) {
        const inner = this._def.schema._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (inner.status === "aborted")
          return INVALID;
        if (inner.status === "dirty")
          status.dirty();
        executeRefinement(inner.value);
        return { status: status.value, value: inner.value };
      } else {
        return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((inner) => {
          if (inner.status === "aborted")
            return INVALID;
          if (inner.status === "dirty")
            status.dirty();
          return executeRefinement(inner.value).then(() => {
            return { status: status.value, value: inner.value };
          });
        });
      }
    }
    if (effect.type === "transform") {
      if (ctx.common.async === false) {
        const base = this._def.schema._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (!isValid(base))
          return INVALID;
        const result = effect.transform(base.value, checkCtx);
        if (result instanceof Promise) {
          throw new Error(`Asynchronous transform encountered during synchronous parse operation. Use .parseAsync instead.`);
        }
        return { status: status.value, value: result };
      } else {
        return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((base) => {
          if (!isValid(base))
            return INVALID;
          return Promise.resolve(effect.transform(base.value, checkCtx)).then((result) => ({
            status: status.value,
            value: result
          }));
        });
      }
    }
    util.assertNever(effect);
  }
};
ZodEffects.create = (schema, effect, params) => {
  return new ZodEffects({
    schema,
    typeName: ZodFirstPartyTypeKind.ZodEffects,
    effect,
    ...processCreateParams(params)
  });
};
ZodEffects.createWithPreprocess = (preprocess2, schema, params) => {
  return new ZodEffects({
    schema,
    effect: { type: "preprocess", transform: preprocess2 },
    typeName: ZodFirstPartyTypeKind.ZodEffects,
    ...processCreateParams(params)
  });
};
var ZodOptional = class extends ZodType {
  _parse(input) {
    const parsedType2 = this._getType(input);
    if (parsedType2 === ZodParsedType.undefined) {
      return OK(void 0);
    }
    return this._def.innerType._parse(input);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodOptional.create = (type, params) => {
  return new ZodOptional({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodOptional,
    ...processCreateParams(params)
  });
};
var ZodNullable = class extends ZodType {
  _parse(input) {
    const parsedType2 = this._getType(input);
    if (parsedType2 === ZodParsedType.null) {
      return OK(null);
    }
    return this._def.innerType._parse(input);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodNullable.create = (type, params) => {
  return new ZodNullable({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodNullable,
    ...processCreateParams(params)
  });
};
var ZodDefault = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    let data = ctx.data;
    if (ctx.parsedType === ZodParsedType.undefined) {
      data = this._def.defaultValue();
    }
    return this._def.innerType._parse({
      data,
      path: ctx.path,
      parent: ctx
    });
  }
  removeDefault() {
    return this._def.innerType;
  }
};
ZodDefault.create = (type, params) => {
  return new ZodDefault({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodDefault,
    defaultValue: typeof params.default === "function" ? params.default : () => params.default,
    ...processCreateParams(params)
  });
};
var ZodCatch = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const newCtx = {
      ...ctx,
      common: {
        ...ctx.common,
        issues: []
      }
    };
    const result = this._def.innerType._parse({
      data: newCtx.data,
      path: newCtx.path,
      parent: {
        ...newCtx
      }
    });
    if (isAsync(result)) {
      return result.then((result2) => {
        return {
          status: "valid",
          value: result2.status === "valid" ? result2.value : this._def.catchValue({
            get error() {
              return new ZodError(newCtx.common.issues);
            },
            input: newCtx.data
          })
        };
      });
    } else {
      return {
        status: "valid",
        value: result.status === "valid" ? result.value : this._def.catchValue({
          get error() {
            return new ZodError(newCtx.common.issues);
          },
          input: newCtx.data
        })
      };
    }
  }
  removeCatch() {
    return this._def.innerType;
  }
};
ZodCatch.create = (type, params) => {
  return new ZodCatch({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodCatch,
    catchValue: typeof params.catch === "function" ? params.catch : () => params.catch,
    ...processCreateParams(params)
  });
};
var ZodNaN = class extends ZodType {
  _parse(input) {
    const parsedType2 = this._getType(input);
    if (parsedType2 !== ZodParsedType.nan) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.nan,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return { status: "valid", value: input.data };
  }
};
ZodNaN.create = (params) => {
  return new ZodNaN({
    typeName: ZodFirstPartyTypeKind.ZodNaN,
    ...processCreateParams(params)
  });
};
var BRAND = /* @__PURE__ */ Symbol("zod_brand");
var ZodBranded = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const data = ctx.data;
    return this._def.type._parse({
      data,
      path: ctx.path,
      parent: ctx
    });
  }
  unwrap() {
    return this._def.type;
  }
};
var ZodPipeline = class _ZodPipeline extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.common.async) {
      const handleAsync = async () => {
        const inResult = await this._def.in._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (inResult.status === "aborted")
          return INVALID;
        if (inResult.status === "dirty") {
          status.dirty();
          return DIRTY(inResult.value);
        } else {
          return this._def.out._parseAsync({
            data: inResult.value,
            path: ctx.path,
            parent: ctx
          });
        }
      };
      return handleAsync();
    } else {
      const inResult = this._def.in._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
      if (inResult.status === "aborted")
        return INVALID;
      if (inResult.status === "dirty") {
        status.dirty();
        return {
          status: "dirty",
          value: inResult.value
        };
      } else {
        return this._def.out._parseSync({
          data: inResult.value,
          path: ctx.path,
          parent: ctx
        });
      }
    }
  }
  static create(a, b) {
    return new _ZodPipeline({
      in: a,
      out: b,
      typeName: ZodFirstPartyTypeKind.ZodPipeline
    });
  }
};
var ZodReadonly = class extends ZodType {
  _parse(input) {
    const result = this._def.innerType._parse(input);
    const freeze = (data) => {
      if (isValid(data)) {
        data.value = Object.freeze(data.value);
      }
      return data;
    };
    return isAsync(result) ? result.then((data) => freeze(data)) : freeze(result);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodReadonly.create = (type, params) => {
  return new ZodReadonly({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodReadonly,
    ...processCreateParams(params)
  });
};
function cleanParams(params, data) {
  const p = typeof params === "function" ? params(data) : typeof params === "string" ? { message: params } : params;
  const p2 = typeof p === "string" ? { message: p } : p;
  return p2;
}
function custom(check2, _params = {}, fatal) {
  if (check2)
    return ZodAny.create().superRefine((data, ctx) => {
      const r = check2(data);
      if (r instanceof Promise) {
        return r.then((r2) => {
          if (!r2) {
            const params = cleanParams(_params, data);
            const _fatal = params.fatal ?? fatal ?? true;
            ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
          }
        });
      }
      if (!r) {
        const params = cleanParams(_params, data);
        const _fatal = params.fatal ?? fatal ?? true;
        ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
      }
      return;
    });
  return ZodAny.create();
}
var late = {
  object: ZodObject.lazycreate
};
var ZodFirstPartyTypeKind;
(function(ZodFirstPartyTypeKind2) {
  ZodFirstPartyTypeKind2["ZodString"] = "ZodString";
  ZodFirstPartyTypeKind2["ZodNumber"] = "ZodNumber";
  ZodFirstPartyTypeKind2["ZodNaN"] = "ZodNaN";
  ZodFirstPartyTypeKind2["ZodBigInt"] = "ZodBigInt";
  ZodFirstPartyTypeKind2["ZodBoolean"] = "ZodBoolean";
  ZodFirstPartyTypeKind2["ZodDate"] = "ZodDate";
  ZodFirstPartyTypeKind2["ZodSymbol"] = "ZodSymbol";
  ZodFirstPartyTypeKind2["ZodUndefined"] = "ZodUndefined";
  ZodFirstPartyTypeKind2["ZodNull"] = "ZodNull";
  ZodFirstPartyTypeKind2["ZodAny"] = "ZodAny";
  ZodFirstPartyTypeKind2["ZodUnknown"] = "ZodUnknown";
  ZodFirstPartyTypeKind2["ZodNever"] = "ZodNever";
  ZodFirstPartyTypeKind2["ZodVoid"] = "ZodVoid";
  ZodFirstPartyTypeKind2["ZodArray"] = "ZodArray";
  ZodFirstPartyTypeKind2["ZodObject"] = "ZodObject";
  ZodFirstPartyTypeKind2["ZodUnion"] = "ZodUnion";
  ZodFirstPartyTypeKind2["ZodDiscriminatedUnion"] = "ZodDiscriminatedUnion";
  ZodFirstPartyTypeKind2["ZodIntersection"] = "ZodIntersection";
  ZodFirstPartyTypeKind2["ZodTuple"] = "ZodTuple";
  ZodFirstPartyTypeKind2["ZodRecord"] = "ZodRecord";
  ZodFirstPartyTypeKind2["ZodMap"] = "ZodMap";
  ZodFirstPartyTypeKind2["ZodSet"] = "ZodSet";
  ZodFirstPartyTypeKind2["ZodFunction"] = "ZodFunction";
  ZodFirstPartyTypeKind2["ZodLazy"] = "ZodLazy";
  ZodFirstPartyTypeKind2["ZodLiteral"] = "ZodLiteral";
  ZodFirstPartyTypeKind2["ZodEnum"] = "ZodEnum";
  ZodFirstPartyTypeKind2["ZodEffects"] = "ZodEffects";
  ZodFirstPartyTypeKind2["ZodNativeEnum"] = "ZodNativeEnum";
  ZodFirstPartyTypeKind2["ZodOptional"] = "ZodOptional";
  ZodFirstPartyTypeKind2["ZodNullable"] = "ZodNullable";
  ZodFirstPartyTypeKind2["ZodDefault"] = "ZodDefault";
  ZodFirstPartyTypeKind2["ZodCatch"] = "ZodCatch";
  ZodFirstPartyTypeKind2["ZodPromise"] = "ZodPromise";
  ZodFirstPartyTypeKind2["ZodBranded"] = "ZodBranded";
  ZodFirstPartyTypeKind2["ZodPipeline"] = "ZodPipeline";
  ZodFirstPartyTypeKind2["ZodReadonly"] = "ZodReadonly";
})(ZodFirstPartyTypeKind || (ZodFirstPartyTypeKind = {}));
var instanceOfType = (cls, params = {
  message: `Input not instance of ${cls.name}`
}) => custom((data) => data instanceof cls, params);
var stringType = ZodString.create;
var numberType = ZodNumber.create;
var nanType = ZodNaN.create;
var bigIntType = ZodBigInt.create;
var booleanType = ZodBoolean.create;
var dateType = ZodDate.create;
var symbolType = ZodSymbol.create;
var undefinedType = ZodUndefined.create;
var nullType = ZodNull.create;
var anyType = ZodAny.create;
var unknownType = ZodUnknown.create;
var neverType = ZodNever.create;
var voidType = ZodVoid.create;
var arrayType = ZodArray.create;
var objectType = ZodObject.create;
var strictObjectType = ZodObject.strictCreate;
var unionType = ZodUnion.create;
var discriminatedUnionType = ZodDiscriminatedUnion.create;
var intersectionType = ZodIntersection.create;
var tupleType = ZodTuple.create;
var recordType = ZodRecord.create;
var mapType = ZodMap.create;
var setType = ZodSet.create;
var functionType = ZodFunction.create;
var lazyType = ZodLazy.create;
var literalType = ZodLiteral.create;
var enumType = ZodEnum.create;
var nativeEnumType = ZodNativeEnum.create;
var promiseType = ZodPromise.create;
var effectsType = ZodEffects.create;
var optionalType = ZodOptional.create;
var nullableType = ZodNullable.create;
var preprocessType = ZodEffects.createWithPreprocess;
var pipelineType = ZodPipeline.create;
var ostring = () => stringType().optional();
var onumber = () => numberType().optional();
var oboolean = () => booleanType().optional();
var coerce = {
  string: ((arg) => ZodString.create({ ...arg, coerce: true })),
  number: ((arg) => ZodNumber.create({ ...arg, coerce: true })),
  boolean: ((arg) => ZodBoolean.create({
    ...arg,
    coerce: true
  })),
  bigint: ((arg) => ZodBigInt.create({ ...arg, coerce: true })),
  date: ((arg) => ZodDate.create({ ...arg, coerce: true }))
};
var NEVER = INVALID;

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/core/core.js
var NEVER2 = Object.freeze({
  status: "aborted"
});
// @__NO_SIDE_EFFECTS__
function $constructor(name, initializer3, params) {
  function init(inst, def) {
    var _a;
    Object.defineProperty(inst, "_zod", {
      value: inst._zod ?? {},
      enumerable: false
    });
    (_a = inst._zod).traits ?? (_a.traits = /* @__PURE__ */ new Set());
    inst._zod.traits.add(name);
    initializer3(inst, def);
    for (const k in _.prototype) {
      if (!(k in inst))
        Object.defineProperty(inst, k, { value: _.prototype[k].bind(inst) });
    }
    inst._zod.constr = _;
    inst._zod.def = def;
  }
  const Parent = params?.Parent ?? Object;
  class Definition extends Parent {
  }
  Object.defineProperty(Definition, "name", { value: name });
  function _(def) {
    var _a;
    const inst = params?.Parent ? new Definition() : this;
    init(inst, def);
    (_a = inst._zod).deferred ?? (_a.deferred = []);
    for (const fn of inst._zod.deferred) {
      fn();
    }
    return inst;
  }
  Object.defineProperty(_, "init", { value: init });
  Object.defineProperty(_, Symbol.hasInstance, {
    value: (inst) => {
      if (params?.Parent && inst instanceof params.Parent)
        return true;
      return inst?._zod?.traits?.has(name);
    }
  });
  Object.defineProperty(_, "name", { value: name });
  return _;
}
var $ZodAsyncError = class extends Error {
  constructor() {
    super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
  }
};
var globalConfig = {};
function config(newConfig) {
  if (newConfig)
    Object.assign(globalConfig, newConfig);
  return globalConfig;
}

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/core/util.js
var util_exports = {};
__export(util_exports, {
  BIGINT_FORMAT_RANGES: () => BIGINT_FORMAT_RANGES,
  Class: () => Class,
  NUMBER_FORMAT_RANGES: () => NUMBER_FORMAT_RANGES,
  aborted: () => aborted,
  allowsEval: () => allowsEval,
  assert: () => assert,
  assertEqual: () => assertEqual,
  assertIs: () => assertIs,
  assertNever: () => assertNever,
  assertNotEqual: () => assertNotEqual,
  assignProp: () => assignProp,
  cached: () => cached,
  captureStackTrace: () => captureStackTrace,
  cleanEnum: () => cleanEnum,
  cleanRegex: () => cleanRegex,
  clone: () => clone,
  createTransparentProxy: () => createTransparentProxy,
  defineLazy: () => defineLazy,
  esc: () => esc,
  escapeRegex: () => escapeRegex,
  extend: () => extend,
  finalizeIssue: () => finalizeIssue,
  floatSafeRemainder: () => floatSafeRemainder2,
  getElementAtPath: () => getElementAtPath,
  getEnumValues: () => getEnumValues,
  getLengthableOrigin: () => getLengthableOrigin,
  getParsedType: () => getParsedType2,
  getSizableOrigin: () => getSizableOrigin,
  isObject: () => isObject,
  isPlainObject: () => isPlainObject,
  issue: () => issue,
  joinValues: () => joinValues,
  jsonStringifyReplacer: () => jsonStringifyReplacer,
  merge: () => merge,
  normalizeParams: () => normalizeParams,
  nullish: () => nullish,
  numKeys: () => numKeys,
  omit: () => omit,
  optionalKeys: () => optionalKeys,
  partial: () => partial,
  pick: () => pick,
  prefixIssues: () => prefixIssues,
  primitiveTypes: () => primitiveTypes,
  promiseAllObject: () => promiseAllObject,
  propertyKeyTypes: () => propertyKeyTypes,
  randomString: () => randomString,
  required: () => required,
  stringifyPrimitive: () => stringifyPrimitive,
  unwrapMessage: () => unwrapMessage
});
function assertEqual(val) {
  return val;
}
function assertNotEqual(val) {
  return val;
}
function assertIs(_arg) {
}
function assertNever(_x) {
  throw new Error();
}
function assert(_) {
}
function getEnumValues(entries) {
  const numericValues = Object.values(entries).filter((v) => typeof v === "number");
  const values = Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
  return values;
}
function joinValues(array2, separator = "|") {
  return array2.map((val) => stringifyPrimitive(val)).join(separator);
}
function jsonStringifyReplacer(_, value) {
  if (typeof value === "bigint")
    return value.toString();
  return value;
}
function cached(getter) {
  const set = false;
  return {
    get value() {
      if (!set) {
        const value = getter();
        Object.defineProperty(this, "value", { value });
        return value;
      }
      throw new Error("cached value already set");
    }
  };
}
function nullish(input) {
  return input === null || input === void 0;
}
function cleanRegex(source) {
  const start = source.startsWith("^") ? 1 : 0;
  const end = source.endsWith("$") ? source.length - 1 : source.length;
  return source.slice(start, end);
}
function floatSafeRemainder2(val, step) {
  const valDecCount = (val.toString().split(".")[1] || "").length;
  const stepDecCount = (step.toString().split(".")[1] || "").length;
  const decCount = valDecCount > stepDecCount ? valDecCount : stepDecCount;
  const valInt = Number.parseInt(val.toFixed(decCount).replace(".", ""));
  const stepInt = Number.parseInt(step.toFixed(decCount).replace(".", ""));
  return valInt % stepInt / 10 ** decCount;
}
function defineLazy(object3, key, getter) {
  const set = false;
  Object.defineProperty(object3, key, {
    get() {
      if (!set) {
        const value = getter();
        object3[key] = value;
        return value;
      }
      throw new Error("cached value already set");
    },
    set(v) {
      Object.defineProperty(object3, key, {
        value: v
        // configurable: true,
      });
    },
    configurable: true
  });
}
function assignProp(target, prop, value) {
  Object.defineProperty(target, prop, {
    value,
    writable: true,
    enumerable: true,
    configurable: true
  });
}
function getElementAtPath(obj, path) {
  if (!path)
    return obj;
  return path.reduce((acc, key) => acc?.[key], obj);
}
function promiseAllObject(promisesObj) {
  const keys = Object.keys(promisesObj);
  const promises = keys.map((key) => promisesObj[key]);
  return Promise.all(promises).then((results) => {
    const resolvedObj = {};
    for (let i = 0; i < keys.length; i++) {
      resolvedObj[keys[i]] = results[i];
    }
    return resolvedObj;
  });
}
function randomString(length = 10) {
  const chars = "abcdefghijklmnopqrstuvwxyz";
  let str = "";
  for (let i = 0; i < length; i++) {
    str += chars[Math.floor(Math.random() * chars.length)];
  }
  return str;
}
function esc(str) {
  return JSON.stringify(str);
}
var captureStackTrace = Error.captureStackTrace ? Error.captureStackTrace : (..._args) => {
};
function isObject(data) {
  return typeof data === "object" && data !== null && !Array.isArray(data);
}
var allowsEval = cached(() => {
  if (typeof navigator !== "undefined" && navigator?.userAgent?.includes("Cloudflare")) {
    return false;
  }
  try {
    const F = Function;
    new F("");
    return true;
  } catch (_) {
    return false;
  }
});
function isPlainObject(o) {
  if (isObject(o) === false)
    return false;
  const ctor = o.constructor;
  if (ctor === void 0)
    return true;
  const prot = ctor.prototype;
  if (isObject(prot) === false)
    return false;
  if (Object.prototype.hasOwnProperty.call(prot, "isPrototypeOf") === false) {
    return false;
  }
  return true;
}
function numKeys(data) {
  let keyCount = 0;
  for (const key in data) {
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      keyCount++;
    }
  }
  return keyCount;
}
var getParsedType2 = (data) => {
  const t = typeof data;
  switch (t) {
    case "undefined":
      return "undefined";
    case "string":
      return "string";
    case "number":
      return Number.isNaN(data) ? "nan" : "number";
    case "boolean":
      return "boolean";
    case "function":
      return "function";
    case "bigint":
      return "bigint";
    case "symbol":
      return "symbol";
    case "object":
      if (Array.isArray(data)) {
        return "array";
      }
      if (data === null) {
        return "null";
      }
      if (data.then && typeof data.then === "function" && data.catch && typeof data.catch === "function") {
        return "promise";
      }
      if (typeof Map !== "undefined" && data instanceof Map) {
        return "map";
      }
      if (typeof Set !== "undefined" && data instanceof Set) {
        return "set";
      }
      if (typeof Date !== "undefined" && data instanceof Date) {
        return "date";
      }
      if (typeof File !== "undefined" && data instanceof File) {
        return "file";
      }
      return "object";
    default:
      throw new Error(`Unknown data type: ${t}`);
  }
};
var propertyKeyTypes = /* @__PURE__ */ new Set(["string", "number", "symbol"]);
var primitiveTypes = /* @__PURE__ */ new Set(["string", "number", "bigint", "boolean", "symbol", "undefined"]);
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function clone(inst, def, params) {
  const cl = new inst._zod.constr(def ?? inst._zod.def);
  if (!def || params?.parent)
    cl._zod.parent = inst;
  return cl;
}
function normalizeParams(_params) {
  const params = _params;
  if (!params)
    return {};
  if (typeof params === "string")
    return { error: () => params };
  if (params?.message !== void 0) {
    if (params?.error !== void 0)
      throw new Error("Cannot specify both `message` and `error` params");
    params.error = params.message;
  }
  delete params.message;
  if (typeof params.error === "string")
    return { ...params, error: () => params.error };
  return params;
}
function createTransparentProxy(getter) {
  let target;
  return new Proxy({}, {
    get(_, prop, receiver) {
      target ?? (target = getter());
      return Reflect.get(target, prop, receiver);
    },
    set(_, prop, value, receiver) {
      target ?? (target = getter());
      return Reflect.set(target, prop, value, receiver);
    },
    has(_, prop) {
      target ?? (target = getter());
      return Reflect.has(target, prop);
    },
    deleteProperty(_, prop) {
      target ?? (target = getter());
      return Reflect.deleteProperty(target, prop);
    },
    ownKeys(_) {
      target ?? (target = getter());
      return Reflect.ownKeys(target);
    },
    getOwnPropertyDescriptor(_, prop) {
      target ?? (target = getter());
      return Reflect.getOwnPropertyDescriptor(target, prop);
    },
    defineProperty(_, prop, descriptor) {
      target ?? (target = getter());
      return Reflect.defineProperty(target, prop, descriptor);
    }
  });
}
function stringifyPrimitive(value) {
  if (typeof value === "bigint")
    return value.toString() + "n";
  if (typeof value === "string")
    return `"${value}"`;
  return `${value}`;
}
function optionalKeys(shape) {
  return Object.keys(shape).filter((k) => {
    return shape[k]._zod.optin === "optional" && shape[k]._zod.optout === "optional";
  });
}
var NUMBER_FORMAT_RANGES = {
  safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
  int32: [-2147483648, 2147483647],
  uint32: [0, 4294967295],
  float32: [-34028234663852886e22, 34028234663852886e22],
  float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
};
var BIGINT_FORMAT_RANGES = {
  int64: [/* @__PURE__ */ BigInt("-9223372036854775808"), /* @__PURE__ */ BigInt("9223372036854775807")],
  uint64: [/* @__PURE__ */ BigInt(0), /* @__PURE__ */ BigInt("18446744073709551615")]
};
function pick(schema, mask) {
  const newShape = {};
  const currDef = schema._zod.def;
  for (const key in mask) {
    if (!(key in currDef.shape)) {
      throw new Error(`Unrecognized key: "${key}"`);
    }
    if (!mask[key])
      continue;
    newShape[key] = currDef.shape[key];
  }
  return clone(schema, {
    ...schema._zod.def,
    shape: newShape,
    checks: []
  });
}
function omit(schema, mask) {
  const newShape = { ...schema._zod.def.shape };
  const currDef = schema._zod.def;
  for (const key in mask) {
    if (!(key in currDef.shape)) {
      throw new Error(`Unrecognized key: "${key}"`);
    }
    if (!mask[key])
      continue;
    delete newShape[key];
  }
  return clone(schema, {
    ...schema._zod.def,
    shape: newShape,
    checks: []
  });
}
function extend(schema, shape) {
  if (!isPlainObject(shape)) {
    throw new Error("Invalid input to extend: expected a plain object");
  }
  const def = {
    ...schema._zod.def,
    get shape() {
      const _shape = { ...schema._zod.def.shape, ...shape };
      assignProp(this, "shape", _shape);
      return _shape;
    },
    checks: []
    // delete existing checks
  };
  return clone(schema, def);
}
function merge(a, b) {
  return clone(a, {
    ...a._zod.def,
    get shape() {
      const _shape = { ...a._zod.def.shape, ...b._zod.def.shape };
      assignProp(this, "shape", _shape);
      return _shape;
    },
    catchall: b._zod.def.catchall,
    checks: []
    // delete existing checks
  });
}
function partial(Class2, schema, mask) {
  const oldShape = schema._zod.def.shape;
  const shape = { ...oldShape };
  if (mask) {
    for (const key in mask) {
      if (!(key in oldShape)) {
        throw new Error(`Unrecognized key: "${key}"`);
      }
      if (!mask[key])
        continue;
      shape[key] = Class2 ? new Class2({
        type: "optional",
        innerType: oldShape[key]
      }) : oldShape[key];
    }
  } else {
    for (const key in oldShape) {
      shape[key] = Class2 ? new Class2({
        type: "optional",
        innerType: oldShape[key]
      }) : oldShape[key];
    }
  }
  return clone(schema, {
    ...schema._zod.def,
    shape,
    checks: []
  });
}
function required(Class2, schema, mask) {
  const oldShape = schema._zod.def.shape;
  const shape = { ...oldShape };
  if (mask) {
    for (const key in mask) {
      if (!(key in shape)) {
        throw new Error(`Unrecognized key: "${key}"`);
      }
      if (!mask[key])
        continue;
      shape[key] = new Class2({
        type: "nonoptional",
        innerType: oldShape[key]
      });
    }
  } else {
    for (const key in oldShape) {
      shape[key] = new Class2({
        type: "nonoptional",
        innerType: oldShape[key]
      });
    }
  }
  return clone(schema, {
    ...schema._zod.def,
    shape,
    // optional: [],
    checks: []
  });
}
function aborted(x, startIndex = 0) {
  for (let i = startIndex; i < x.issues.length; i++) {
    if (x.issues[i]?.continue !== true)
      return true;
  }
  return false;
}
function prefixIssues(path, issues) {
  return issues.map((iss) => {
    var _a;
    (_a = iss).path ?? (_a.path = []);
    iss.path.unshift(path);
    return iss;
  });
}
function unwrapMessage(message) {
  return typeof message === "string" ? message : message?.message;
}
function finalizeIssue(iss, ctx, config2) {
  const full = { ...iss, path: iss.path ?? [] };
  if (!iss.message) {
    const message = unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config2.customError?.(iss)) ?? unwrapMessage(config2.localeError?.(iss)) ?? "Invalid input";
    full.message = message;
  }
  delete full.inst;
  delete full.continue;
  if (!ctx?.reportInput) {
    delete full.input;
  }
  return full;
}
function getSizableOrigin(input) {
  if (input instanceof Set)
    return "set";
  if (input instanceof Map)
    return "map";
  if (input instanceof File)
    return "file";
  return "unknown";
}
function getLengthableOrigin(input) {
  if (Array.isArray(input))
    return "array";
  if (typeof input === "string")
    return "string";
  return "unknown";
}
function issue(...args) {
  const [iss, input, inst] = args;
  if (typeof iss === "string") {
    return {
      message: iss,
      code: "custom",
      input,
      inst
    };
  }
  return { ...iss };
}
function cleanEnum(obj) {
  return Object.entries(obj).filter(([k, _]) => {
    return Number.isNaN(Number.parseInt(k, 10));
  }).map((el) => el[1]);
}
var Class = class {
  constructor(..._args) {
  }
};

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/core/errors.js
var initializer = (inst, def) => {
  inst.name = "$ZodError";
  Object.defineProperty(inst, "_zod", {
    value: inst._zod,
    enumerable: false
  });
  Object.defineProperty(inst, "issues", {
    value: def,
    enumerable: false
  });
  Object.defineProperty(inst, "message", {
    get() {
      return JSON.stringify(def, jsonStringifyReplacer, 2);
    },
    enumerable: true
    // configurable: false,
  });
  Object.defineProperty(inst, "toString", {
    value: () => inst.message,
    enumerable: false
  });
};
var $ZodError = $constructor("$ZodError", initializer);
var $ZodRealError = $constructor("$ZodError", initializer, { Parent: Error });
function flattenError(error2, mapper = (issue2) => issue2.message) {
  const fieldErrors = {};
  const formErrors = [];
  for (const sub of error2.issues) {
    if (sub.path.length > 0) {
      fieldErrors[sub.path[0]] = fieldErrors[sub.path[0]] || [];
      fieldErrors[sub.path[0]].push(mapper(sub));
    } else {
      formErrors.push(mapper(sub));
    }
  }
  return { formErrors, fieldErrors };
}
function formatError(error2, _mapper) {
  const mapper = _mapper || function(issue2) {
    return issue2.message;
  };
  const fieldErrors = { _errors: [] };
  const processError = (error3) => {
    for (const issue2 of error3.issues) {
      if (issue2.code === "invalid_union" && issue2.errors.length) {
        issue2.errors.map((issues) => processError({ issues }));
      } else if (issue2.code === "invalid_key") {
        processError({ issues: issue2.issues });
      } else if (issue2.code === "invalid_element") {
        processError({ issues: issue2.issues });
      } else if (issue2.path.length === 0) {
        fieldErrors._errors.push(mapper(issue2));
      } else {
        let curr = fieldErrors;
        let i = 0;
        while (i < issue2.path.length) {
          const el = issue2.path[i];
          const terminal = i === issue2.path.length - 1;
          if (!terminal) {
            curr[el] = curr[el] || { _errors: [] };
          } else {
            curr[el] = curr[el] || { _errors: [] };
            curr[el]._errors.push(mapper(issue2));
          }
          curr = curr[el];
          i++;
        }
      }
    }
  };
  processError(error2);
  return fieldErrors;
}

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/core/parse.js
var _parse = (_Err) => (schema, value, _ctx, _params) => {
  const ctx = _ctx ? Object.assign(_ctx, { async: false }) : { async: false };
  const result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise) {
    throw new $ZodAsyncError();
  }
  if (result.issues.length) {
    const e = new (_params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
    captureStackTrace(e, _params?.callee);
    throw e;
  }
  return result.value;
};
var parse = /* @__PURE__ */ _parse($ZodRealError);
var _parseAsync = (_Err) => async (schema, value, _ctx, params) => {
  const ctx = _ctx ? Object.assign(_ctx, { async: true }) : { async: true };
  let result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  if (result.issues.length) {
    const e = new (params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
    captureStackTrace(e, params?.callee);
    throw e;
  }
  return result.value;
};
var parseAsync = /* @__PURE__ */ _parseAsync($ZodRealError);
var _safeParse = (_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
  const result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise) {
    throw new $ZodAsyncError();
  }
  return result.issues.length ? {
    success: false,
    error: new (_Err ?? $ZodError)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  } : { success: true, data: result.value };
};
var safeParse = /* @__PURE__ */ _safeParse($ZodRealError);
var _safeParseAsync = (_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? Object.assign(_ctx, { async: true }) : { async: true };
  let result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  return result.issues.length ? {
    success: false,
    error: new _Err(result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  } : { success: true, data: result.value };
};
var safeParseAsync = /* @__PURE__ */ _safeParseAsync($ZodRealError);

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/core/regexes.js
var cuid = /^[cC][^\s-]{8,}$/;
var cuid2 = /^[0-9a-z]+$/;
var ulid = /^[0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{26}$/;
var xid = /^[0-9a-vA-V]{20}$/;
var ksuid = /^[A-Za-z0-9]{27}$/;
var nanoid = /^[a-zA-Z0-9_-]{21}$/;
var duration = /^P(?:(\d+W)|(?!.*W)(?=\d|T\d)(\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d+)?S)?)?)$/;
var guid = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
var uuid = (version2) => {
  if (!version2)
    return /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000)$/;
  return new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${version2}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`);
};
var email = /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-\.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
var _emoji = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`;
function emoji() {
  return new RegExp(_emoji, "u");
}
var ipv4 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
var ipv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|::|([0-9a-fA-F]{1,4})?::([0-9a-fA-F]{1,4}:?){0,6})$/;
var cidrv4 = /^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/([0-9]|[1-2][0-9]|3[0-2])$/;
var cidrv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|::|([0-9a-fA-F]{1,4})?::([0-9a-fA-F]{1,4}:?){0,6})\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
var base64 = /^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/;
var base64url = /^[A-Za-z0-9_-]*$/;
var hostname = /^([a-zA-Z0-9-]+\.)*[a-zA-Z0-9-]+$/;
var e164 = /^\+(?:[0-9]){6,14}[0-9]$/;
var dateSource = `(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))`;
var date = /* @__PURE__ */ new RegExp(`^${dateSource}$`);
function timeSource(args) {
  const hhmm = `(?:[01]\\d|2[0-3]):[0-5]\\d`;
  const regex = typeof args.precision === "number" ? args.precision === -1 ? `${hhmm}` : args.precision === 0 ? `${hhmm}:[0-5]\\d` : `${hhmm}:[0-5]\\d\\.\\d{${args.precision}}` : `${hhmm}(?::[0-5]\\d(?:\\.\\d+)?)?`;
  return regex;
}
function time(args) {
  return new RegExp(`^${timeSource(args)}$`);
}
function datetime(args) {
  const time3 = timeSource({ precision: args.precision });
  const opts = ["Z"];
  if (args.local)
    opts.push("");
  if (args.offset)
    opts.push(`([+-]\\d{2}:\\d{2})`);
  const timeRegex2 = `${time3}(?:${opts.join("|")})`;
  return new RegExp(`^${dateSource}T(?:${timeRegex2})$`);
}
var string = (params) => {
  const regex = params ? `[\\s\\S]{${params?.minimum ?? 0},${params?.maximum ?? ""}}` : `[\\s\\S]*`;
  return new RegExp(`^${regex}$`);
};
var integer = /^\d+$/;
var number = /^-?\d+(?:\.\d+)?/i;
var boolean = /true|false/i;
var _null = /null/i;
var lowercase = /^[^A-Z]*$/;
var uppercase = /^[^a-z]*$/;

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/core/checks.js
var $ZodCheck = /* @__PURE__ */ $constructor("$ZodCheck", (inst, def) => {
  var _a;
  inst._zod ?? (inst._zod = {});
  inst._zod.def = def;
  (_a = inst._zod).onattach ?? (_a.onattach = []);
});
var numericOriginMap = {
  number: "number",
  bigint: "bigint",
  object: "date"
};
var $ZodCheckLessThan = /* @__PURE__ */ $constructor("$ZodCheckLessThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    const curr = (def.inclusive ? bag.maximum : bag.exclusiveMaximum) ?? Number.POSITIVE_INFINITY;
    if (def.value < curr) {
      if (def.inclusive)
        bag.maximum = def.value;
      else
        bag.exclusiveMaximum = def.value;
    }
  });
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value <= def.value : payload.value < def.value) {
      return;
    }
    payload.issues.push({
      origin,
      code: "too_big",
      maximum: def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckGreaterThan = /* @__PURE__ */ $constructor("$ZodCheckGreaterThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    const curr = (def.inclusive ? bag.minimum : bag.exclusiveMinimum) ?? Number.NEGATIVE_INFINITY;
    if (def.value > curr) {
      if (def.inclusive)
        bag.minimum = def.value;
      else
        bag.exclusiveMinimum = def.value;
    }
  });
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value >= def.value : payload.value > def.value) {
      return;
    }
    payload.issues.push({
      origin,
      code: "too_small",
      minimum: def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckMultipleOf = /* @__PURE__ */ $constructor("$ZodCheckMultipleOf", (inst, def) => {
  $ZodCheck.init(inst, def);
  inst._zod.onattach.push((inst2) => {
    var _a;
    (_a = inst2._zod.bag).multipleOf ?? (_a.multipleOf = def.value);
  });
  inst._zod.check = (payload) => {
    if (typeof payload.value !== typeof def.value)
      throw new Error("Cannot mix number and bigint in multiple_of check.");
    const isMultiple = typeof payload.value === "bigint" ? payload.value % def.value === BigInt(0) : floatSafeRemainder2(payload.value, def.value) === 0;
    if (isMultiple)
      return;
    payload.issues.push({
      origin: typeof payload.value,
      code: "not_multiple_of",
      divisor: def.value,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckNumberFormat = /* @__PURE__ */ $constructor("$ZodCheckNumberFormat", (inst, def) => {
  $ZodCheck.init(inst, def);
  def.format = def.format || "float64";
  const isInt = def.format?.includes("int");
  const origin = isInt ? "int" : "number";
  const [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.format = def.format;
    bag.minimum = minimum;
    bag.maximum = maximum;
    if (isInt)
      bag.pattern = integer;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    if (isInt) {
      if (!Number.isInteger(input)) {
        payload.issues.push({
          expected: origin,
          format: def.format,
          code: "invalid_type",
          input,
          inst
        });
        return;
      }
      if (!Number.isSafeInteger(input)) {
        if (input > 0) {
          payload.issues.push({
            input,
            code: "too_big",
            maximum: Number.MAX_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            continue: !def.abort
          });
        } else {
          payload.issues.push({
            input,
            code: "too_small",
            minimum: Number.MIN_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            continue: !def.abort
          });
        }
        return;
      }
    }
    if (input < minimum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_small",
        minimum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
    if (input > maximum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_big",
        maximum,
        inst
      });
    }
  };
});
var $ZodCheckMaxLength = /* @__PURE__ */ $constructor("$ZodCheckMaxLength", (inst, def) => {
  var _a;
  $ZodCheck.init(inst, def);
  (_a = inst._zod.def).when ?? (_a.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== void 0;
  });
  inst._zod.onattach.push((inst2) => {
    const curr = inst2._zod.bag.maximum ?? Number.POSITIVE_INFINITY;
    if (def.maximum < curr)
      inst2._zod.bag.maximum = def.maximum;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length <= def.maximum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_big",
      maximum: def.maximum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckMinLength = /* @__PURE__ */ $constructor("$ZodCheckMinLength", (inst, def) => {
  var _a;
  $ZodCheck.init(inst, def);
  (_a = inst._zod.def).when ?? (_a.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== void 0;
  });
  inst._zod.onattach.push((inst2) => {
    const curr = inst2._zod.bag.minimum ?? Number.NEGATIVE_INFINITY;
    if (def.minimum > curr)
      inst2._zod.bag.minimum = def.minimum;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length >= def.minimum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_small",
      minimum: def.minimum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckLengthEquals = /* @__PURE__ */ $constructor("$ZodCheckLengthEquals", (inst, def) => {
  var _a;
  $ZodCheck.init(inst, def);
  (_a = inst._zod.def).when ?? (_a.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== void 0;
  });
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.minimum = def.length;
    bag.maximum = def.length;
    bag.length = def.length;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length === def.length)
      return;
    const origin = getLengthableOrigin(input);
    const tooBig = length > def.length;
    payload.issues.push({
      origin,
      ...tooBig ? { code: "too_big", maximum: def.length } : { code: "too_small", minimum: def.length },
      inclusive: true,
      exact: true,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckStringFormat = /* @__PURE__ */ $constructor("$ZodCheckStringFormat", (inst, def) => {
  var _a, _b;
  $ZodCheck.init(inst, def);
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.format = def.format;
    if (def.pattern) {
      bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
      bag.patterns.add(def.pattern);
    }
  });
  if (def.pattern)
    (_a = inst._zod).check ?? (_a.check = (payload) => {
      def.pattern.lastIndex = 0;
      if (def.pattern.test(payload.value))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: def.format,
        input: payload.value,
        ...def.pattern ? { pattern: def.pattern.toString() } : {},
        inst,
        continue: !def.abort
      });
    });
  else
    (_b = inst._zod).check ?? (_b.check = () => {
    });
});
var $ZodCheckRegex = /* @__PURE__ */ $constructor("$ZodCheckRegex", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    def.pattern.lastIndex = 0;
    if (def.pattern.test(payload.value))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "regex",
      input: payload.value,
      pattern: def.pattern.toString(),
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckLowerCase = /* @__PURE__ */ $constructor("$ZodCheckLowerCase", (inst, def) => {
  def.pattern ?? (def.pattern = lowercase);
  $ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckUpperCase = /* @__PURE__ */ $constructor("$ZodCheckUpperCase", (inst, def) => {
  def.pattern ?? (def.pattern = uppercase);
  $ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckIncludes = /* @__PURE__ */ $constructor("$ZodCheckIncludes", (inst, def) => {
  $ZodCheck.init(inst, def);
  const escapedRegex = escapeRegex(def.includes);
  const pattern = new RegExp(typeof def.position === "number" ? `^.{${def.position}}${escapedRegex}` : escapedRegex);
  def.pattern = pattern;
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.includes(def.includes, def.position))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "includes",
      includes: def.includes,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckStartsWith = /* @__PURE__ */ $constructor("$ZodCheckStartsWith", (inst, def) => {
  $ZodCheck.init(inst, def);
  const pattern = new RegExp(`^${escapeRegex(def.prefix)}.*`);
  def.pattern ?? (def.pattern = pattern);
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.startsWith(def.prefix))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "starts_with",
      prefix: def.prefix,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckEndsWith = /* @__PURE__ */ $constructor("$ZodCheckEndsWith", (inst, def) => {
  $ZodCheck.init(inst, def);
  const pattern = new RegExp(`.*${escapeRegex(def.suffix)}$`);
  def.pattern ?? (def.pattern = pattern);
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.endsWith(def.suffix))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "ends_with",
      suffix: def.suffix,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckOverwrite = /* @__PURE__ */ $constructor("$ZodCheckOverwrite", (inst, def) => {
  $ZodCheck.init(inst, def);
  inst._zod.check = (payload) => {
    payload.value = def.tx(payload.value);
  };
});

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/core/doc.js
var Doc = class {
  constructor(args = []) {
    this.content = [];
    this.indent = 0;
    if (this)
      this.args = args;
  }
  indented(fn) {
    this.indent += 1;
    fn(this);
    this.indent -= 1;
  }
  write(arg) {
    if (typeof arg === "function") {
      arg(this, { execution: "sync" });
      arg(this, { execution: "async" });
      return;
    }
    const content = arg;
    const lines = content.split("\n").filter((x) => x);
    const minIndent = Math.min(...lines.map((x) => x.length - x.trimStart().length));
    const dedented = lines.map((x) => x.slice(minIndent)).map((x) => " ".repeat(this.indent * 2) + x);
    for (const line of dedented) {
      this.content.push(line);
    }
  }
  compile() {
    const F = Function;
    const args = this?.args;
    const content = this?.content ?? [``];
    const lines = [...content.map((x) => `  ${x}`)];
    return new F(...args, lines.join("\n"));
  }
};

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/core/versions.js
var version = {
  major: 4,
  minor: 0,
  patch: 0
};

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/core/schemas.js
var $ZodType = /* @__PURE__ */ $constructor("$ZodType", (inst, def) => {
  var _a;
  inst ?? (inst = {});
  inst._zod.def = def;
  inst._zod.bag = inst._zod.bag || {};
  inst._zod.version = version;
  const checks = [...inst._zod.def.checks ?? []];
  if (inst._zod.traits.has("$ZodCheck")) {
    checks.unshift(inst);
  }
  for (const ch of checks) {
    for (const fn of ch._zod.onattach) {
      fn(inst);
    }
  }
  if (checks.length === 0) {
    (_a = inst._zod).deferred ?? (_a.deferred = []);
    inst._zod.deferred?.push(() => {
      inst._zod.run = inst._zod.parse;
    });
  } else {
    const runChecks = (payload, checks2, ctx) => {
      let isAborted2 = aborted(payload);
      let asyncResult;
      for (const ch of checks2) {
        if (ch._zod.def.when) {
          const shouldRun = ch._zod.def.when(payload);
          if (!shouldRun)
            continue;
        } else if (isAborted2) {
          continue;
        }
        const currLen = payload.issues.length;
        const _ = ch._zod.check(payload);
        if (_ instanceof Promise && ctx?.async === false) {
          throw new $ZodAsyncError();
        }
        if (asyncResult || _ instanceof Promise) {
          asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
            await _;
            const nextLen = payload.issues.length;
            if (nextLen === currLen)
              return;
            if (!isAborted2)
              isAborted2 = aborted(payload, currLen);
          });
        } else {
          const nextLen = payload.issues.length;
          if (nextLen === currLen)
            continue;
          if (!isAborted2)
            isAborted2 = aborted(payload, currLen);
        }
      }
      if (asyncResult) {
        return asyncResult.then(() => {
          return payload;
        });
      }
      return payload;
    };
    inst._zod.run = (payload, ctx) => {
      const result = inst._zod.parse(payload, ctx);
      if (result instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError();
        return result.then((result2) => runChecks(result2, checks, ctx));
      }
      return runChecks(result, checks, ctx);
    };
  }
  inst["~standard"] = {
    validate: (value) => {
      try {
        const r = safeParse(inst, value);
        return r.success ? { value: r.data } : { issues: r.error?.issues };
      } catch (_) {
        return safeParseAsync(inst, value).then((r) => r.success ? { value: r.data } : { issues: r.error?.issues });
      }
    },
    vendor: "zod",
    version: 1
  };
});
var $ZodString = /* @__PURE__ */ $constructor("$ZodString", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = [...inst?._zod.bag?.patterns ?? []].pop() ?? string(inst._zod.bag);
  inst._zod.parse = (payload, _) => {
    if (def.coerce)
      try {
        payload.value = String(payload.value);
      } catch (_2) {
      }
    if (typeof payload.value === "string")
      return payload;
    payload.issues.push({
      expected: "string",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
var $ZodStringFormat = /* @__PURE__ */ $constructor("$ZodStringFormat", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  $ZodString.init(inst, def);
});
var $ZodGUID = /* @__PURE__ */ $constructor("$ZodGUID", (inst, def) => {
  def.pattern ?? (def.pattern = guid);
  $ZodStringFormat.init(inst, def);
});
var $ZodUUID = /* @__PURE__ */ $constructor("$ZodUUID", (inst, def) => {
  if (def.version) {
    const versionMap = {
      v1: 1,
      v2: 2,
      v3: 3,
      v4: 4,
      v5: 5,
      v6: 6,
      v7: 7,
      v8: 8
    };
    const v = versionMap[def.version];
    if (v === void 0)
      throw new Error(`Invalid UUID version: "${def.version}"`);
    def.pattern ?? (def.pattern = uuid(v));
  } else
    def.pattern ?? (def.pattern = uuid());
  $ZodStringFormat.init(inst, def);
});
var $ZodEmail = /* @__PURE__ */ $constructor("$ZodEmail", (inst, def) => {
  def.pattern ?? (def.pattern = email);
  $ZodStringFormat.init(inst, def);
});
var $ZodURL = /* @__PURE__ */ $constructor("$ZodURL", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    try {
      const orig = payload.value;
      const url = new URL(orig);
      const href = url.href;
      if (def.hostname) {
        def.hostname.lastIndex = 0;
        if (!def.hostname.test(url.hostname)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid hostname",
            pattern: hostname.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        }
      }
      if (def.protocol) {
        def.protocol.lastIndex = 0;
        if (!def.protocol.test(url.protocol.endsWith(":") ? url.protocol.slice(0, -1) : url.protocol)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid protocol",
            pattern: def.protocol.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        }
      }
      if (!orig.endsWith("/") && href.endsWith("/")) {
        payload.value = href.slice(0, -1);
      } else {
        payload.value = href;
      }
      return;
    } catch (_) {
      payload.issues.push({
        code: "invalid_format",
        format: "url",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodEmoji = /* @__PURE__ */ $constructor("$ZodEmoji", (inst, def) => {
  def.pattern ?? (def.pattern = emoji());
  $ZodStringFormat.init(inst, def);
});
var $ZodNanoID = /* @__PURE__ */ $constructor("$ZodNanoID", (inst, def) => {
  def.pattern ?? (def.pattern = nanoid);
  $ZodStringFormat.init(inst, def);
});
var $ZodCUID = /* @__PURE__ */ $constructor("$ZodCUID", (inst, def) => {
  def.pattern ?? (def.pattern = cuid);
  $ZodStringFormat.init(inst, def);
});
var $ZodCUID2 = /* @__PURE__ */ $constructor("$ZodCUID2", (inst, def) => {
  def.pattern ?? (def.pattern = cuid2);
  $ZodStringFormat.init(inst, def);
});
var $ZodULID = /* @__PURE__ */ $constructor("$ZodULID", (inst, def) => {
  def.pattern ?? (def.pattern = ulid);
  $ZodStringFormat.init(inst, def);
});
var $ZodXID = /* @__PURE__ */ $constructor("$ZodXID", (inst, def) => {
  def.pattern ?? (def.pattern = xid);
  $ZodStringFormat.init(inst, def);
});
var $ZodKSUID = /* @__PURE__ */ $constructor("$ZodKSUID", (inst, def) => {
  def.pattern ?? (def.pattern = ksuid);
  $ZodStringFormat.init(inst, def);
});
var $ZodISODateTime = /* @__PURE__ */ $constructor("$ZodISODateTime", (inst, def) => {
  def.pattern ?? (def.pattern = datetime(def));
  $ZodStringFormat.init(inst, def);
});
var $ZodISODate = /* @__PURE__ */ $constructor("$ZodISODate", (inst, def) => {
  def.pattern ?? (def.pattern = date);
  $ZodStringFormat.init(inst, def);
});
var $ZodISOTime = /* @__PURE__ */ $constructor("$ZodISOTime", (inst, def) => {
  def.pattern ?? (def.pattern = time(def));
  $ZodStringFormat.init(inst, def);
});
var $ZodISODuration = /* @__PURE__ */ $constructor("$ZodISODuration", (inst, def) => {
  def.pattern ?? (def.pattern = duration);
  $ZodStringFormat.init(inst, def);
});
var $ZodIPv4 = /* @__PURE__ */ $constructor("$ZodIPv4", (inst, def) => {
  def.pattern ?? (def.pattern = ipv4);
  $ZodStringFormat.init(inst, def);
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.format = `ipv4`;
  });
});
var $ZodIPv6 = /* @__PURE__ */ $constructor("$ZodIPv6", (inst, def) => {
  def.pattern ?? (def.pattern = ipv6);
  $ZodStringFormat.init(inst, def);
  inst._zod.onattach.push((inst2) => {
    const bag = inst2._zod.bag;
    bag.format = `ipv6`;
  });
  inst._zod.check = (payload) => {
    try {
      new URL(`http://[${payload.value}]`);
    } catch {
      payload.issues.push({
        code: "invalid_format",
        format: "ipv6",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodCIDRv4 = /* @__PURE__ */ $constructor("$ZodCIDRv4", (inst, def) => {
  def.pattern ?? (def.pattern = cidrv4);
  $ZodStringFormat.init(inst, def);
});
var $ZodCIDRv6 = /* @__PURE__ */ $constructor("$ZodCIDRv6", (inst, def) => {
  def.pattern ?? (def.pattern = cidrv6);
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    const [address, prefix] = payload.value.split("/");
    try {
      if (!prefix)
        throw new Error();
      const prefixNum = Number(prefix);
      if (`${prefixNum}` !== prefix)
        throw new Error();
      if (prefixNum < 0 || prefixNum > 128)
        throw new Error();
      new URL(`http://[${address}]`);
    } catch {
      payload.issues.push({
        code: "invalid_format",
        format: "cidrv6",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
function isValidBase64(data) {
  if (data === "")
    return true;
  if (data.length % 4 !== 0)
    return false;
  try {
    atob(data);
    return true;
  } catch {
    return false;
  }
}
var $ZodBase64 = /* @__PURE__ */ $constructor("$ZodBase64", (inst, def) => {
  def.pattern ?? (def.pattern = base64);
  $ZodStringFormat.init(inst, def);
  inst._zod.onattach.push((inst2) => {
    inst2._zod.bag.contentEncoding = "base64";
  });
  inst._zod.check = (payload) => {
    if (isValidBase64(payload.value))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "base64",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
function isValidBase64URL(data) {
  if (!base64url.test(data))
    return false;
  const base642 = data.replace(/[-_]/g, (c) => c === "-" ? "+" : "/");
  const padded = base642.padEnd(Math.ceil(base642.length / 4) * 4, "=");
  return isValidBase64(padded);
}
var $ZodBase64URL = /* @__PURE__ */ $constructor("$ZodBase64URL", (inst, def) => {
  def.pattern ?? (def.pattern = base64url);
  $ZodStringFormat.init(inst, def);
  inst._zod.onattach.push((inst2) => {
    inst2._zod.bag.contentEncoding = "base64url";
  });
  inst._zod.check = (payload) => {
    if (isValidBase64URL(payload.value))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "base64url",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodE164 = /* @__PURE__ */ $constructor("$ZodE164", (inst, def) => {
  def.pattern ?? (def.pattern = e164);
  $ZodStringFormat.init(inst, def);
});
function isValidJWT2(token, algorithm = null) {
  try {
    const tokensParts = token.split(".");
    if (tokensParts.length !== 3)
      return false;
    const [header] = tokensParts;
    if (!header)
      return false;
    const parsedHeader = JSON.parse(atob(header));
    if ("typ" in parsedHeader && parsedHeader?.typ !== "JWT")
      return false;
    if (!parsedHeader.alg)
      return false;
    if (algorithm && (!("alg" in parsedHeader) || parsedHeader.alg !== algorithm))
      return false;
    return true;
  } catch {
    return false;
  }
}
var $ZodJWT = /* @__PURE__ */ $constructor("$ZodJWT", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    if (isValidJWT2(payload.value, def.alg))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "jwt",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodNumber = /* @__PURE__ */ $constructor("$ZodNumber", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = inst._zod.bag.pattern ?? number;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Number(payload.value);
      } catch (_) {
      }
    const input = payload.value;
    if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) {
      return payload;
    }
    const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? "Infinity" : void 0 : void 0;
    payload.issues.push({
      expected: "number",
      code: "invalid_type",
      input,
      inst,
      ...received ? { received } : {}
    });
    return payload;
  };
});
var $ZodNumberFormat = /* @__PURE__ */ $constructor("$ZodNumber", (inst, def) => {
  $ZodCheckNumberFormat.init(inst, def);
  $ZodNumber.init(inst, def);
});
var $ZodBoolean = /* @__PURE__ */ $constructor("$ZodBoolean", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = boolean;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Boolean(payload.value);
      } catch (_) {
      }
    const input = payload.value;
    if (typeof input === "boolean")
      return payload;
    payload.issues.push({
      expected: "boolean",
      code: "invalid_type",
      input,
      inst
    });
    return payload;
  };
});
var $ZodNull = /* @__PURE__ */ $constructor("$ZodNull", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = _null;
  inst._zod.values = /* @__PURE__ */ new Set([null]);
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (input === null)
      return payload;
    payload.issues.push({
      expected: "null",
      code: "invalid_type",
      input,
      inst
    });
    return payload;
  };
});
var $ZodUnknown = /* @__PURE__ */ $constructor("$ZodUnknown", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload) => payload;
});
var $ZodNever = /* @__PURE__ */ $constructor("$ZodNever", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _ctx) => {
    payload.issues.push({
      expected: "never",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
function handleArrayResult(result, final, index) {
  if (result.issues.length) {
    final.issues.push(...prefixIssues(index, result.issues));
  }
  final.value[index] = result.value;
}
var $ZodArray = /* @__PURE__ */ $constructor("$ZodArray", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!Array.isArray(input)) {
      payload.issues.push({
        expected: "array",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = Array(input.length);
    const proms = [];
    for (let i = 0; i < input.length; i++) {
      const item = input[i];
      const result = def.element._zod.run({
        value: item,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        proms.push(result.then((result2) => handleArrayResult(result2, payload, i)));
      } else {
        handleArrayResult(result, payload, i);
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => payload);
    }
    return payload;
  };
});
function handleObjectResult(result, final, key) {
  if (result.issues.length) {
    final.issues.push(...prefixIssues(key, result.issues));
  }
  final.value[key] = result.value;
}
function handleOptionalObjectResult(result, final, key, input) {
  if (result.issues.length) {
    if (input[key] === void 0) {
      if (key in input) {
        final.value[key] = void 0;
      } else {
        final.value[key] = result.value;
      }
    } else {
      final.issues.push(...prefixIssues(key, result.issues));
    }
  } else if (result.value === void 0) {
    if (key in input)
      final.value[key] = void 0;
  } else {
    final.value[key] = result.value;
  }
}
var $ZodObject = /* @__PURE__ */ $constructor("$ZodObject", (inst, def) => {
  $ZodType.init(inst, def);
  const _normalized = cached(() => {
    const keys = Object.keys(def.shape);
    for (const k of keys) {
      if (!(def.shape[k] instanceof $ZodType)) {
        throw new Error(`Invalid element at key "${k}": expected a Zod schema`);
      }
    }
    const okeys = optionalKeys(def.shape);
    return {
      shape: def.shape,
      keys,
      keySet: new Set(keys),
      numKeys: keys.length,
      optionalKeys: new Set(okeys)
    };
  });
  defineLazy(inst._zod, "propValues", () => {
    const shape = def.shape;
    const propValues = {};
    for (const key in shape) {
      const field = shape[key]._zod;
      if (field.values) {
        propValues[key] ?? (propValues[key] = /* @__PURE__ */ new Set());
        for (const v of field.values)
          propValues[key].add(v);
      }
    }
    return propValues;
  });
  const generateFastpass = (shape) => {
    const doc = new Doc(["shape", "payload", "ctx"]);
    const normalized = _normalized.value;
    const parseStr = (key) => {
      const k = esc(key);
      return `shape[${k}]._zod.run({ value: input[${k}], issues: [] }, ctx)`;
    };
    doc.write(`const input = payload.value;`);
    const ids = /* @__PURE__ */ Object.create(null);
    let counter = 0;
    for (const key of normalized.keys) {
      ids[key] = `key_${counter++}`;
    }
    doc.write(`const newResult = {}`);
    for (const key of normalized.keys) {
      if (normalized.optionalKeys.has(key)) {
        const id = ids[key];
        doc.write(`const ${id} = ${parseStr(key)};`);
        const k = esc(key);
        doc.write(`
        if (${id}.issues.length) {
          if (input[${k}] === undefined) {
            if (${k} in input) {
              newResult[${k}] = undefined;
            }
          } else {
            payload.issues = payload.issues.concat(
              ${id}.issues.map((iss) => ({
                ...iss,
                path: iss.path ? [${k}, ...iss.path] : [${k}],
              }))
            );
          }
        } else if (${id}.value === undefined) {
          if (${k} in input) newResult[${k}] = undefined;
        } else {
          newResult[${k}] = ${id}.value;
        }
        `);
      } else {
        const id = ids[key];
        doc.write(`const ${id} = ${parseStr(key)};`);
        doc.write(`
          if (${id}.issues.length) payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
            ...iss,
            path: iss.path ? [${esc(key)}, ...iss.path] : [${esc(key)}]
          })));`);
        doc.write(`newResult[${esc(key)}] = ${id}.value`);
      }
    }
    doc.write(`payload.value = newResult;`);
    doc.write(`return payload;`);
    const fn = doc.compile();
    return (payload, ctx) => fn(shape, payload, ctx);
  };
  let fastpass;
  const isObject2 = isObject;
  const jit = !globalConfig.jitless;
  const allowsEval2 = allowsEval;
  const fastEnabled = jit && allowsEval2.value;
  const catchall = def.catchall;
  let value;
  inst._zod.parse = (payload, ctx) => {
    value ?? (value = _normalized.value);
    const input = payload.value;
    if (!isObject2(input)) {
      payload.issues.push({
        expected: "object",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    const proms = [];
    if (jit && fastEnabled && ctx?.async === false && ctx.jitless !== true) {
      if (!fastpass)
        fastpass = generateFastpass(def.shape);
      payload = fastpass(payload, ctx);
    } else {
      payload.value = {};
      const shape = value.shape;
      for (const key of value.keys) {
        const el = shape[key];
        const r = el._zod.run({ value: input[key], issues: [] }, ctx);
        const isOptional = el._zod.optin === "optional" && el._zod.optout === "optional";
        if (r instanceof Promise) {
          proms.push(r.then((r2) => isOptional ? handleOptionalObjectResult(r2, payload, key, input) : handleObjectResult(r2, payload, key)));
        } else if (isOptional) {
          handleOptionalObjectResult(r, payload, key, input);
        } else {
          handleObjectResult(r, payload, key);
        }
      }
    }
    if (!catchall) {
      return proms.length ? Promise.all(proms).then(() => payload) : payload;
    }
    const unrecognized = [];
    const keySet = value.keySet;
    const _catchall = catchall._zod;
    const t = _catchall.def.type;
    for (const key of Object.keys(input)) {
      if (keySet.has(key))
        continue;
      if (t === "never") {
        unrecognized.push(key);
        continue;
      }
      const r = _catchall.run({ value: input[key], issues: [] }, ctx);
      if (r instanceof Promise) {
        proms.push(r.then((r2) => handleObjectResult(r2, payload, key)));
      } else {
        handleObjectResult(r, payload, key);
      }
    }
    if (unrecognized.length) {
      payload.issues.push({
        code: "unrecognized_keys",
        keys: unrecognized,
        input,
        inst
      });
    }
    if (!proms.length)
      return payload;
    return Promise.all(proms).then(() => {
      return payload;
    });
  };
});
function handleUnionResults(results, final, inst, ctx) {
  for (const result of results) {
    if (result.issues.length === 0) {
      final.value = result.value;
      return final;
    }
  }
  final.issues.push({
    code: "invalid_union",
    input: final.value,
    inst,
    errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  });
  return final;
}
var $ZodUnion = /* @__PURE__ */ $constructor("$ZodUnion", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "optin", () => def.options.some((o) => o._zod.optin === "optional") ? "optional" : void 0);
  defineLazy(inst._zod, "optout", () => def.options.some((o) => o._zod.optout === "optional") ? "optional" : void 0);
  defineLazy(inst._zod, "values", () => {
    if (def.options.every((o) => o._zod.values)) {
      return new Set(def.options.flatMap((option) => Array.from(option._zod.values)));
    }
    return void 0;
  });
  defineLazy(inst._zod, "pattern", () => {
    if (def.options.every((o) => o._zod.pattern)) {
      const patterns = def.options.map((o) => o._zod.pattern);
      return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
    }
    return void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    let async = false;
    const results = [];
    for (const option of def.options) {
      const result = option._zod.run({
        value: payload.value,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        results.push(result);
        async = true;
      } else {
        if (result.issues.length === 0)
          return result;
        results.push(result);
      }
    }
    if (!async)
      return handleUnionResults(results, payload, inst, ctx);
    return Promise.all(results).then((results2) => {
      return handleUnionResults(results2, payload, inst, ctx);
    });
  };
});
var $ZodDiscriminatedUnion = /* @__PURE__ */ $constructor("$ZodDiscriminatedUnion", (inst, def) => {
  $ZodUnion.init(inst, def);
  const _super = inst._zod.parse;
  defineLazy(inst._zod, "propValues", () => {
    const propValues = {};
    for (const option of def.options) {
      const pv = option._zod.propValues;
      if (!pv || Object.keys(pv).length === 0)
        throw new Error(`Invalid discriminated union option at index "${def.options.indexOf(option)}"`);
      for (const [k, v] of Object.entries(pv)) {
        if (!propValues[k])
          propValues[k] = /* @__PURE__ */ new Set();
        for (const val of v) {
          propValues[k].add(val);
        }
      }
    }
    return propValues;
  });
  const disc = cached(() => {
    const opts = def.options;
    const map = /* @__PURE__ */ new Map();
    for (const o of opts) {
      const values = o._zod.propValues[def.discriminator];
      if (!values || values.size === 0)
        throw new Error(`Invalid discriminated union option at index "${def.options.indexOf(o)}"`);
      for (const v of values) {
        if (map.has(v)) {
          throw new Error(`Duplicate discriminator value "${String(v)}"`);
        }
        map.set(v, o);
      }
    }
    return map;
  });
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!isObject(input)) {
      payload.issues.push({
        code: "invalid_type",
        expected: "object",
        input,
        inst
      });
      return payload;
    }
    const opt = disc.value.get(input?.[def.discriminator]);
    if (opt) {
      return opt._zod.run(payload, ctx);
    }
    if (def.unionFallback) {
      return _super(payload, ctx);
    }
    payload.issues.push({
      code: "invalid_union",
      errors: [],
      note: "No matching discriminator",
      input,
      path: [def.discriminator],
      inst
    });
    return payload;
  };
});
var $ZodIntersection = /* @__PURE__ */ $constructor("$ZodIntersection", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    const left = def.left._zod.run({ value: input, issues: [] }, ctx);
    const right = def.right._zod.run({ value: input, issues: [] }, ctx);
    const async = left instanceof Promise || right instanceof Promise;
    if (async) {
      return Promise.all([left, right]).then(([left2, right2]) => {
        return handleIntersectionResults(payload, left2, right2);
      });
    }
    return handleIntersectionResults(payload, left, right);
  };
});
function mergeValues2(a, b) {
  if (a === b) {
    return { valid: true, data: a };
  }
  if (a instanceof Date && b instanceof Date && +a === +b) {
    return { valid: true, data: a };
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const bKeys = Object.keys(b);
    const sharedKeys = Object.keys(a).filter((key) => bKeys.indexOf(key) !== -1);
    const newObj = { ...a, ...b };
    for (const key of sharedKeys) {
      const sharedValue = mergeValues2(a[key], b[key]);
      if (!sharedValue.valid) {
        return {
          valid: false,
          mergeErrorPath: [key, ...sharedValue.mergeErrorPath]
        };
      }
      newObj[key] = sharedValue.data;
    }
    return { valid: true, data: newObj };
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      return { valid: false, mergeErrorPath: [] };
    }
    const newArray = [];
    for (let index = 0; index < a.length; index++) {
      const itemA = a[index];
      const itemB = b[index];
      const sharedValue = mergeValues2(itemA, itemB);
      if (!sharedValue.valid) {
        return {
          valid: false,
          mergeErrorPath: [index, ...sharedValue.mergeErrorPath]
        };
      }
      newArray.push(sharedValue.data);
    }
    return { valid: true, data: newArray };
  }
  return { valid: false, mergeErrorPath: [] };
}
function handleIntersectionResults(result, left, right) {
  if (left.issues.length) {
    result.issues.push(...left.issues);
  }
  if (right.issues.length) {
    result.issues.push(...right.issues);
  }
  if (aborted(result))
    return result;
  const merged = mergeValues2(left.value, right.value);
  if (!merged.valid) {
    throw new Error(`Unmergable intersection. Error path: ${JSON.stringify(merged.mergeErrorPath)}`);
  }
  result.value = merged.data;
  return result;
}
var $ZodRecord = /* @__PURE__ */ $constructor("$ZodRecord", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!isPlainObject(input)) {
      payload.issues.push({
        expected: "record",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    const proms = [];
    if (def.keyType._zod.values) {
      const values = def.keyType._zod.values;
      payload.value = {};
      for (const key of values) {
        if (typeof key === "string" || typeof key === "number" || typeof key === "symbol") {
          const result = def.valueType._zod.run({ value: input[key], issues: [] }, ctx);
          if (result instanceof Promise) {
            proms.push(result.then((result2) => {
              if (result2.issues.length) {
                payload.issues.push(...prefixIssues(key, result2.issues));
              }
              payload.value[key] = result2.value;
            }));
          } else {
            if (result.issues.length) {
              payload.issues.push(...prefixIssues(key, result.issues));
            }
            payload.value[key] = result.value;
          }
        }
      }
      let unrecognized;
      for (const key in input) {
        if (!values.has(key)) {
          unrecognized = unrecognized ?? [];
          unrecognized.push(key);
        }
      }
      if (unrecognized && unrecognized.length > 0) {
        payload.issues.push({
          code: "unrecognized_keys",
          input,
          inst,
          keys: unrecognized
        });
      }
    } else {
      payload.value = {};
      for (const key of Reflect.ownKeys(input)) {
        if (key === "__proto__")
          continue;
        const keyResult = def.keyType._zod.run({ value: key, issues: [] }, ctx);
        if (keyResult instanceof Promise) {
          throw new Error("Async schemas not supported in object keys currently");
        }
        if (keyResult.issues.length) {
          payload.issues.push({
            origin: "record",
            code: "invalid_key",
            issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
            input: key,
            path: [key],
            inst
          });
          payload.value[keyResult.value] = keyResult.value;
          continue;
        }
        const result = def.valueType._zod.run({ value: input[key], issues: [] }, ctx);
        if (result instanceof Promise) {
          proms.push(result.then((result2) => {
            if (result2.issues.length) {
              payload.issues.push(...prefixIssues(key, result2.issues));
            }
            payload.value[keyResult.value] = result2.value;
          }));
        } else {
          if (result.issues.length) {
            payload.issues.push(...prefixIssues(key, result.issues));
          }
          payload.value[keyResult.value] = result.value;
        }
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => payload);
    }
    return payload;
  };
});
var $ZodEnum = /* @__PURE__ */ $constructor("$ZodEnum", (inst, def) => {
  $ZodType.init(inst, def);
  const values = getEnumValues(def.entries);
  inst._zod.values = new Set(values);
  inst._zod.pattern = new RegExp(`^(${values.filter((k) => propertyKeyTypes.has(typeof k)).map((o) => typeof o === "string" ? escapeRegex(o) : o.toString()).join("|")})$`);
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (inst._zod.values.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values,
      input,
      inst
    });
    return payload;
  };
});
var $ZodLiteral = /* @__PURE__ */ $constructor("$ZodLiteral", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.values = new Set(def.values);
  inst._zod.pattern = new RegExp(`^(${def.values.map((o) => typeof o === "string" ? escapeRegex(o) : o ? o.toString() : String(o)).join("|")})$`);
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (inst._zod.values.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values: def.values,
      input,
      inst
    });
    return payload;
  };
});
var $ZodTransform = /* @__PURE__ */ $constructor("$ZodTransform", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _ctx) => {
    const _out = def.transform(payload.value, payload);
    if (_ctx.async) {
      const output = _out instanceof Promise ? _out : Promise.resolve(_out);
      return output.then((output2) => {
        payload.value = output2;
        return payload;
      });
    }
    if (_out instanceof Promise) {
      throw new $ZodAsyncError();
    }
    payload.value = _out;
    return payload;
  };
});
var $ZodOptional = /* @__PURE__ */ $constructor("$ZodOptional", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  inst._zod.optout = "optional";
  defineLazy(inst._zod, "values", () => {
    return def.innerType._zod.values ? /* @__PURE__ */ new Set([...def.innerType._zod.values, void 0]) : void 0;
  });
  defineLazy(inst._zod, "pattern", () => {
    const pattern = def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)})?$`) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    if (def.innerType._zod.optin === "optional") {
      return def.innerType._zod.run(payload, ctx);
    }
    if (payload.value === void 0) {
      return payload;
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodNullable = /* @__PURE__ */ $constructor("$ZodNullable", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "optin", () => def.innerType._zod.optin);
  defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
  defineLazy(inst._zod, "pattern", () => {
    const pattern = def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : void 0;
  });
  defineLazy(inst._zod, "values", () => {
    return def.innerType._zod.values ? /* @__PURE__ */ new Set([...def.innerType._zod.values, null]) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === null)
      return payload;
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodDefault = /* @__PURE__ */ $constructor("$ZodDefault", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === void 0) {
      payload.value = def.defaultValue;
      return payload;
    }
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result2) => handleDefaultResult(result2, def));
    }
    return handleDefaultResult(result, def);
  };
});
function handleDefaultResult(payload, def) {
  if (payload.value === void 0) {
    payload.value = def.defaultValue;
  }
  return payload;
}
var $ZodPrefault = /* @__PURE__ */ $constructor("$ZodPrefault", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === void 0) {
      payload.value = def.defaultValue;
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodNonOptional = /* @__PURE__ */ $constructor("$ZodNonOptional", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "values", () => {
    const v = def.innerType._zod.values;
    return v ? new Set([...v].filter((x) => x !== void 0)) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result2) => handleNonOptionalResult(result2, inst));
    }
    return handleNonOptionalResult(result, inst);
  };
});
function handleNonOptionalResult(payload, inst) {
  if (!payload.issues.length && payload.value === void 0) {
    payload.issues.push({
      code: "invalid_type",
      expected: "nonoptional",
      input: payload.value,
      inst
    });
  }
  return payload;
}
var $ZodCatch = /* @__PURE__ */ $constructor("$ZodCatch", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result2) => {
        payload.value = result2.value;
        if (result2.issues.length) {
          payload.value = def.catchValue({
            ...payload,
            error: {
              issues: result2.issues.map((iss) => finalizeIssue(iss, ctx, config()))
            },
            input: payload.value
          });
          payload.issues = [];
        }
        return payload;
      });
    }
    payload.value = result.value;
    if (result.issues.length) {
      payload.value = def.catchValue({
        ...payload,
        error: {
          issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config()))
        },
        input: payload.value
      });
      payload.issues = [];
    }
    return payload;
  };
});
var $ZodPipe = /* @__PURE__ */ $constructor("$ZodPipe", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "values", () => def.in._zod.values);
  defineLazy(inst._zod, "optin", () => def.in._zod.optin);
  defineLazy(inst._zod, "optout", () => def.out._zod.optout);
  inst._zod.parse = (payload, ctx) => {
    const left = def.in._zod.run(payload, ctx);
    if (left instanceof Promise) {
      return left.then((left2) => handlePipeResult(left2, def, ctx));
    }
    return handlePipeResult(left, def, ctx);
  };
});
function handlePipeResult(left, def, ctx) {
  if (aborted(left)) {
    return left;
  }
  return def.out._zod.run({ value: left.value, issues: left.issues }, ctx);
}
var $ZodReadonly = /* @__PURE__ */ $constructor("$ZodReadonly", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "propValues", () => def.innerType._zod.propValues);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  defineLazy(inst._zod, "optin", () => def.innerType._zod.optin);
  defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
  inst._zod.parse = (payload, ctx) => {
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then(handleReadonlyResult);
    }
    return handleReadonlyResult(result);
  };
});
function handleReadonlyResult(payload) {
  payload.value = Object.freeze(payload.value);
  return payload;
}
var $ZodCustom = /* @__PURE__ */ $constructor("$ZodCustom", (inst, def) => {
  $ZodCheck.init(inst, def);
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _) => {
    return payload;
  };
  inst._zod.check = (payload) => {
    const input = payload.value;
    const r = def.fn(input);
    if (r instanceof Promise) {
      return r.then((r2) => handleRefineResult(r2, payload, input, inst));
    }
    handleRefineResult(r, payload, input, inst);
    return;
  };
});
function handleRefineResult(result, payload, input, inst) {
  if (!result) {
    const _iss = {
      code: "custom",
      input,
      inst,
      // incorporates params.error into issue reporting
      path: [...inst._zod.def.path ?? []],
      // incorporates params.error into issue reporting
      continue: !inst._zod.def.abort
      // params: inst._zod.def.params,
    };
    if (inst._zod.def.params)
      _iss.params = inst._zod.def.params;
    payload.issues.push(issue(_iss));
  }
}

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/locales/en.js
var parsedType = (data) => {
  const t = typeof data;
  switch (t) {
    case "number": {
      return Number.isNaN(data) ? "NaN" : "number";
    }
    case "object": {
      if (Array.isArray(data)) {
        return "array";
      }
      if (data === null) {
        return "null";
      }
      if (Object.getPrototypeOf(data) !== Object.prototype && data.constructor) {
        return data.constructor.name;
      }
    }
  }
  return t;
};
var error = () => {
  const Sizable = {
    string: { unit: "characters", verb: "to have" },
    file: { unit: "bytes", verb: "to have" },
    array: { unit: "items", verb: "to have" },
    set: { unit: "items", verb: "to have" }
  };
  function getSizing(origin) {
    return Sizable[origin] ?? null;
  }
  const Nouns = {
    regex: "input",
    email: "email address",
    url: "URL",
    emoji: "emoji",
    uuid: "UUID",
    uuidv4: "UUIDv4",
    uuidv6: "UUIDv6",
    nanoid: "nanoid",
    guid: "GUID",
    cuid: "cuid",
    cuid2: "cuid2",
    ulid: "ULID",
    xid: "XID",
    ksuid: "KSUID",
    datetime: "ISO datetime",
    date: "ISO date",
    time: "ISO time",
    duration: "ISO duration",
    ipv4: "IPv4 address",
    ipv6: "IPv6 address",
    cidrv4: "IPv4 range",
    cidrv6: "IPv6 range",
    base64: "base64-encoded string",
    base64url: "base64url-encoded string",
    json_string: "JSON string",
    e164: "E.164 number",
    jwt: "JWT",
    template_literal: "input"
  };
  return (issue2) => {
    switch (issue2.code) {
      case "invalid_type":
        return `Invalid input: expected ${issue2.expected}, received ${parsedType(issue2.input)}`;
      case "invalid_value":
        if (issue2.values.length === 1)
          return `Invalid input: expected ${stringifyPrimitive(issue2.values[0])}`;
        return `Invalid option: expected one of ${joinValues(issue2.values, "|")}`;
      case "too_big": {
        const adj = issue2.inclusive ? "<=" : "<";
        const sizing = getSizing(issue2.origin);
        if (sizing)
          return `Too big: expected ${issue2.origin ?? "value"} to have ${adj}${issue2.maximum.toString()} ${sizing.unit ?? "elements"}`;
        return `Too big: expected ${issue2.origin ?? "value"} to be ${adj}${issue2.maximum.toString()}`;
      }
      case "too_small": {
        const adj = issue2.inclusive ? ">=" : ">";
        const sizing = getSizing(issue2.origin);
        if (sizing) {
          return `Too small: expected ${issue2.origin} to have ${adj}${issue2.minimum.toString()} ${sizing.unit}`;
        }
        return `Too small: expected ${issue2.origin} to be ${adj}${issue2.minimum.toString()}`;
      }
      case "invalid_format": {
        const _issue = issue2;
        if (_issue.format === "starts_with") {
          return `Invalid string: must start with "${_issue.prefix}"`;
        }
        if (_issue.format === "ends_with")
          return `Invalid string: must end with "${_issue.suffix}"`;
        if (_issue.format === "includes")
          return `Invalid string: must include "${_issue.includes}"`;
        if (_issue.format === "regex")
          return `Invalid string: must match pattern ${_issue.pattern}`;
        return `Invalid ${Nouns[_issue.format] ?? issue2.format}`;
      }
      case "not_multiple_of":
        return `Invalid number: must be a multiple of ${issue2.divisor}`;
      case "unrecognized_keys":
        return `Unrecognized key${issue2.keys.length > 1 ? "s" : ""}: ${joinValues(issue2.keys, ", ")}`;
      case "invalid_key":
        return `Invalid key in ${issue2.origin}`;
      case "invalid_union":
        return "Invalid input";
      case "invalid_element":
        return `Invalid value in ${issue2.origin}`;
      default:
        return `Invalid input`;
    }
  };
};
function en_default2() {
  return {
    localeError: error()
  };
}

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/core/registries.js
var $ZodRegistry = class {
  constructor() {
    this._map = /* @__PURE__ */ new Map();
    this._idmap = /* @__PURE__ */ new Map();
  }
  add(schema, ..._meta) {
    const meta = _meta[0];
    this._map.set(schema, meta);
    if (meta && typeof meta === "object" && "id" in meta) {
      if (this._idmap.has(meta.id)) {
        throw new Error(`ID ${meta.id} already exists in the registry`);
      }
      this._idmap.set(meta.id, schema);
    }
    return this;
  }
  clear() {
    this._map = /* @__PURE__ */ new Map();
    this._idmap = /* @__PURE__ */ new Map();
    return this;
  }
  remove(schema) {
    const meta = this._map.get(schema);
    if (meta && typeof meta === "object" && "id" in meta) {
      this._idmap.delete(meta.id);
    }
    this._map.delete(schema);
    return this;
  }
  get(schema) {
    const p = schema._zod.parent;
    if (p) {
      const pm = { ...this.get(p) ?? {} };
      delete pm.id;
      return { ...pm, ...this._map.get(schema) };
    }
    return this._map.get(schema);
  }
  has(schema) {
    return this._map.has(schema);
  }
};
function registry() {
  return new $ZodRegistry();
}
var globalRegistry = /* @__PURE__ */ registry();

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/core/api.js
function _string(Class2, params) {
  return new Class2({
    type: "string",
    ...normalizeParams(params)
  });
}
function _email(Class2, params) {
  return new Class2({
    type: "string",
    format: "email",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _guid(Class2, params) {
  return new Class2({
    type: "string",
    format: "guid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _uuid(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _uuidv4(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v4",
    ...normalizeParams(params)
  });
}
function _uuidv6(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v6",
    ...normalizeParams(params)
  });
}
function _uuidv7(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v7",
    ...normalizeParams(params)
  });
}
function _url(Class2, params) {
  return new Class2({
    type: "string",
    format: "url",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _emoji2(Class2, params) {
  return new Class2({
    type: "string",
    format: "emoji",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _nanoid(Class2, params) {
  return new Class2({
    type: "string",
    format: "nanoid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cuid(Class2, params) {
  return new Class2({
    type: "string",
    format: "cuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cuid2(Class2, params) {
  return new Class2({
    type: "string",
    format: "cuid2",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ulid(Class2, params) {
  return new Class2({
    type: "string",
    format: "ulid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _xid(Class2, params) {
  return new Class2({
    type: "string",
    format: "xid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ksuid(Class2, params) {
  return new Class2({
    type: "string",
    format: "ksuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ipv4(Class2, params) {
  return new Class2({
    type: "string",
    format: "ipv4",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ipv6(Class2, params) {
  return new Class2({
    type: "string",
    format: "ipv6",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cidrv4(Class2, params) {
  return new Class2({
    type: "string",
    format: "cidrv4",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cidrv6(Class2, params) {
  return new Class2({
    type: "string",
    format: "cidrv6",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _base64(Class2, params) {
  return new Class2({
    type: "string",
    format: "base64",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _base64url(Class2, params) {
  return new Class2({
    type: "string",
    format: "base64url",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _e164(Class2, params) {
  return new Class2({
    type: "string",
    format: "e164",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _jwt(Class2, params) {
  return new Class2({
    type: "string",
    format: "jwt",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _isoDateTime(Class2, params) {
  return new Class2({
    type: "string",
    format: "datetime",
    check: "string_format",
    offset: false,
    local: false,
    precision: null,
    ...normalizeParams(params)
  });
}
function _isoDate(Class2, params) {
  return new Class2({
    type: "string",
    format: "date",
    check: "string_format",
    ...normalizeParams(params)
  });
}
function _isoTime(Class2, params) {
  return new Class2({
    type: "string",
    format: "time",
    check: "string_format",
    precision: null,
    ...normalizeParams(params)
  });
}
function _isoDuration(Class2, params) {
  return new Class2({
    type: "string",
    format: "duration",
    check: "string_format",
    ...normalizeParams(params)
  });
}
function _number(Class2, params) {
  return new Class2({
    type: "number",
    checks: [],
    ...normalizeParams(params)
  });
}
function _int(Class2, params) {
  return new Class2({
    type: "number",
    check: "number_format",
    abort: false,
    format: "safeint",
    ...normalizeParams(params)
  });
}
function _boolean(Class2, params) {
  return new Class2({
    type: "boolean",
    ...normalizeParams(params)
  });
}
function _null2(Class2, params) {
  return new Class2({
    type: "null",
    ...normalizeParams(params)
  });
}
function _unknown(Class2) {
  return new Class2({
    type: "unknown"
  });
}
function _never(Class2, params) {
  return new Class2({
    type: "never",
    ...normalizeParams(params)
  });
}
function _lt(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: false
  });
}
function _lte(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
function _gt(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: false
  });
}
function _gte(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
function _multipleOf(value, params) {
  return new $ZodCheckMultipleOf({
    check: "multiple_of",
    ...normalizeParams(params),
    value
  });
}
function _maxLength(maximum, params) {
  const ch = new $ZodCheckMaxLength({
    check: "max_length",
    ...normalizeParams(params),
    maximum
  });
  return ch;
}
function _minLength(minimum, params) {
  return new $ZodCheckMinLength({
    check: "min_length",
    ...normalizeParams(params),
    minimum
  });
}
function _length(length, params) {
  return new $ZodCheckLengthEquals({
    check: "length_equals",
    ...normalizeParams(params),
    length
  });
}
function _regex(pattern, params) {
  return new $ZodCheckRegex({
    check: "string_format",
    format: "regex",
    ...normalizeParams(params),
    pattern
  });
}
function _lowercase(params) {
  return new $ZodCheckLowerCase({
    check: "string_format",
    format: "lowercase",
    ...normalizeParams(params)
  });
}
function _uppercase(params) {
  return new $ZodCheckUpperCase({
    check: "string_format",
    format: "uppercase",
    ...normalizeParams(params)
  });
}
function _includes(includes, params) {
  return new $ZodCheckIncludes({
    check: "string_format",
    format: "includes",
    ...normalizeParams(params),
    includes
  });
}
function _startsWith(prefix, params) {
  return new $ZodCheckStartsWith({
    check: "string_format",
    format: "starts_with",
    ...normalizeParams(params),
    prefix
  });
}
function _endsWith(suffix, params) {
  return new $ZodCheckEndsWith({
    check: "string_format",
    format: "ends_with",
    ...normalizeParams(params),
    suffix
  });
}
function _overwrite(tx) {
  return new $ZodCheckOverwrite({
    check: "overwrite",
    tx
  });
}
function _normalize(form) {
  return _overwrite((input) => input.normalize(form));
}
function _trim() {
  return _overwrite((input) => input.trim());
}
function _toLowerCase() {
  return _overwrite((input) => input.toLowerCase());
}
function _toUpperCase() {
  return _overwrite((input) => input.toUpperCase());
}
function _array(Class2, element, params) {
  return new Class2({
    type: "array",
    element,
    // get element() {
    //   return element;
    // },
    ...normalizeParams(params)
  });
}
function _custom(Class2, fn, _params) {
  const norm = normalizeParams(_params);
  norm.abort ?? (norm.abort = true);
  const schema = new Class2({
    type: "custom",
    check: "custom",
    fn,
    ...norm
  });
  return schema;
}
function _refine(Class2, fn, _params) {
  const schema = new Class2({
    type: "custom",
    check: "custom",
    fn,
    ...normalizeParams(_params)
  });
  return schema;
}

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/core/to-json-schema.js
var JSONSchemaGenerator = class {
  constructor(params) {
    this.counter = 0;
    this.metadataRegistry = params?.metadata ?? globalRegistry;
    this.target = params?.target ?? "draft-2020-12";
    this.unrepresentable = params?.unrepresentable ?? "throw";
    this.override = params?.override ?? (() => {
    });
    this.io = params?.io ?? "output";
    this.seen = /* @__PURE__ */ new Map();
  }
  process(schema, _params = { path: [], schemaPath: [] }) {
    var _a;
    const def = schema._zod.def;
    const formatMap = {
      guid: "uuid",
      url: "uri",
      datetime: "date-time",
      json_string: "json-string",
      regex: ""
      // do not set
    };
    const seen = this.seen.get(schema);
    if (seen) {
      seen.count++;
      const isCycle = _params.schemaPath.includes(schema);
      if (isCycle) {
        seen.cycle = _params.path;
      }
      return seen.schema;
    }
    const result = { schema: {}, count: 1, cycle: void 0, path: _params.path };
    this.seen.set(schema, result);
    const overrideSchema = schema._zod.toJSONSchema?.();
    if (overrideSchema) {
      result.schema = overrideSchema;
    } else {
      const params = {
        ..._params,
        schemaPath: [..._params.schemaPath, schema],
        path: _params.path
      };
      const parent = schema._zod.parent;
      if (parent) {
        result.ref = parent;
        this.process(parent, params);
        this.seen.get(parent).isParent = true;
      } else {
        const _json = result.schema;
        switch (def.type) {
          case "string": {
            const json = _json;
            json.type = "string";
            const { minimum, maximum, format, patterns, contentEncoding } = schema._zod.bag;
            if (typeof minimum === "number")
              json.minLength = minimum;
            if (typeof maximum === "number")
              json.maxLength = maximum;
            if (format) {
              json.format = formatMap[format] ?? format;
              if (json.format === "")
                delete json.format;
            }
            if (contentEncoding)
              json.contentEncoding = contentEncoding;
            if (patterns && patterns.size > 0) {
              const regexes = [...patterns];
              if (regexes.length === 1)
                json.pattern = regexes[0].source;
              else if (regexes.length > 1) {
                result.schema.allOf = [
                  ...regexes.map((regex) => ({
                    ...this.target === "draft-7" ? { type: "string" } : {},
                    pattern: regex.source
                  }))
                ];
              }
            }
            break;
          }
          case "number": {
            const json = _json;
            const { minimum, maximum, format, multipleOf, exclusiveMaximum, exclusiveMinimum } = schema._zod.bag;
            if (typeof format === "string" && format.includes("int"))
              json.type = "integer";
            else
              json.type = "number";
            if (typeof exclusiveMinimum === "number")
              json.exclusiveMinimum = exclusiveMinimum;
            if (typeof minimum === "number") {
              json.minimum = minimum;
              if (typeof exclusiveMinimum === "number") {
                if (exclusiveMinimum >= minimum)
                  delete json.minimum;
                else
                  delete json.exclusiveMinimum;
              }
            }
            if (typeof exclusiveMaximum === "number")
              json.exclusiveMaximum = exclusiveMaximum;
            if (typeof maximum === "number") {
              json.maximum = maximum;
              if (typeof exclusiveMaximum === "number") {
                if (exclusiveMaximum <= maximum)
                  delete json.maximum;
                else
                  delete json.exclusiveMaximum;
              }
            }
            if (typeof multipleOf === "number")
              json.multipleOf = multipleOf;
            break;
          }
          case "boolean": {
            const json = _json;
            json.type = "boolean";
            break;
          }
          case "bigint": {
            if (this.unrepresentable === "throw") {
              throw new Error("BigInt cannot be represented in JSON Schema");
            }
            break;
          }
          case "symbol": {
            if (this.unrepresentable === "throw") {
              throw new Error("Symbols cannot be represented in JSON Schema");
            }
            break;
          }
          case "null": {
            _json.type = "null";
            break;
          }
          case "any": {
            break;
          }
          case "unknown": {
            break;
          }
          case "undefined": {
            if (this.unrepresentable === "throw") {
              throw new Error("Undefined cannot be represented in JSON Schema");
            }
            break;
          }
          case "void": {
            if (this.unrepresentable === "throw") {
              throw new Error("Void cannot be represented in JSON Schema");
            }
            break;
          }
          case "never": {
            _json.not = {};
            break;
          }
          case "date": {
            if (this.unrepresentable === "throw") {
              throw new Error("Date cannot be represented in JSON Schema");
            }
            break;
          }
          case "array": {
            const json = _json;
            const { minimum, maximum } = schema._zod.bag;
            if (typeof minimum === "number")
              json.minItems = minimum;
            if (typeof maximum === "number")
              json.maxItems = maximum;
            json.type = "array";
            json.items = this.process(def.element, { ...params, path: [...params.path, "items"] });
            break;
          }
          case "object": {
            const json = _json;
            json.type = "object";
            json.properties = {};
            const shape = def.shape;
            for (const key in shape) {
              json.properties[key] = this.process(shape[key], {
                ...params,
                path: [...params.path, "properties", key]
              });
            }
            const allKeys = new Set(Object.keys(shape));
            const requiredKeys = new Set([...allKeys].filter((key) => {
              const v = def.shape[key]._zod;
              if (this.io === "input") {
                return v.optin === void 0;
              } else {
                return v.optout === void 0;
              }
            }));
            if (requiredKeys.size > 0) {
              json.required = Array.from(requiredKeys);
            }
            if (def.catchall?._zod.def.type === "never") {
              json.additionalProperties = false;
            } else if (!def.catchall) {
              if (this.io === "output")
                json.additionalProperties = false;
            } else if (def.catchall) {
              json.additionalProperties = this.process(def.catchall, {
                ...params,
                path: [...params.path, "additionalProperties"]
              });
            }
            break;
          }
          case "union": {
            const json = _json;
            json.anyOf = def.options.map((x, i) => this.process(x, {
              ...params,
              path: [...params.path, "anyOf", i]
            }));
            break;
          }
          case "intersection": {
            const json = _json;
            const a = this.process(def.left, {
              ...params,
              path: [...params.path, "allOf", 0]
            });
            const b = this.process(def.right, {
              ...params,
              path: [...params.path, "allOf", 1]
            });
            const isSimpleIntersection = (val) => "allOf" in val && Object.keys(val).length === 1;
            const allOf = [
              ...isSimpleIntersection(a) ? a.allOf : [a],
              ...isSimpleIntersection(b) ? b.allOf : [b]
            ];
            json.allOf = allOf;
            break;
          }
          case "tuple": {
            const json = _json;
            json.type = "array";
            const prefixItems = def.items.map((x, i) => this.process(x, { ...params, path: [...params.path, "prefixItems", i] }));
            if (this.target === "draft-2020-12") {
              json.prefixItems = prefixItems;
            } else {
              json.items = prefixItems;
            }
            if (def.rest) {
              const rest = this.process(def.rest, {
                ...params,
                path: [...params.path, "items"]
              });
              if (this.target === "draft-2020-12") {
                json.items = rest;
              } else {
                json.additionalItems = rest;
              }
            }
            if (def.rest) {
              json.items = this.process(def.rest, {
                ...params,
                path: [...params.path, "items"]
              });
            }
            const { minimum, maximum } = schema._zod.bag;
            if (typeof minimum === "number")
              json.minItems = minimum;
            if (typeof maximum === "number")
              json.maxItems = maximum;
            break;
          }
          case "record": {
            const json = _json;
            json.type = "object";
            json.propertyNames = this.process(def.keyType, { ...params, path: [...params.path, "propertyNames"] });
            json.additionalProperties = this.process(def.valueType, {
              ...params,
              path: [...params.path, "additionalProperties"]
            });
            break;
          }
          case "map": {
            if (this.unrepresentable === "throw") {
              throw new Error("Map cannot be represented in JSON Schema");
            }
            break;
          }
          case "set": {
            if (this.unrepresentable === "throw") {
              throw new Error("Set cannot be represented in JSON Schema");
            }
            break;
          }
          case "enum": {
            const json = _json;
            const values = getEnumValues(def.entries);
            if (values.every((v) => typeof v === "number"))
              json.type = "number";
            if (values.every((v) => typeof v === "string"))
              json.type = "string";
            json.enum = values;
            break;
          }
          case "literal": {
            const json = _json;
            const vals = [];
            for (const val of def.values) {
              if (val === void 0) {
                if (this.unrepresentable === "throw") {
                  throw new Error("Literal `undefined` cannot be represented in JSON Schema");
                } else {
                }
              } else if (typeof val === "bigint") {
                if (this.unrepresentable === "throw") {
                  throw new Error("BigInt literals cannot be represented in JSON Schema");
                } else {
                  vals.push(Number(val));
                }
              } else {
                vals.push(val);
              }
            }
            if (vals.length === 0) {
            } else if (vals.length === 1) {
              const val = vals[0];
              json.type = val === null ? "null" : typeof val;
              json.const = val;
            } else {
              if (vals.every((v) => typeof v === "number"))
                json.type = "number";
              if (vals.every((v) => typeof v === "string"))
                json.type = "string";
              if (vals.every((v) => typeof v === "boolean"))
                json.type = "string";
              if (vals.every((v) => v === null))
                json.type = "null";
              json.enum = vals;
            }
            break;
          }
          case "file": {
            const json = _json;
            const file = {
              type: "string",
              format: "binary",
              contentEncoding: "binary"
            };
            const { minimum, maximum, mime } = schema._zod.bag;
            if (minimum !== void 0)
              file.minLength = minimum;
            if (maximum !== void 0)
              file.maxLength = maximum;
            if (mime) {
              if (mime.length === 1) {
                file.contentMediaType = mime[0];
                Object.assign(json, file);
              } else {
                json.anyOf = mime.map((m) => {
                  const mFile = { ...file, contentMediaType: m };
                  return mFile;
                });
              }
            } else {
              Object.assign(json, file);
            }
            break;
          }
          case "transform": {
            if (this.unrepresentable === "throw") {
              throw new Error("Transforms cannot be represented in JSON Schema");
            }
            break;
          }
          case "nullable": {
            const inner = this.process(def.innerType, params);
            _json.anyOf = [inner, { type: "null" }];
            break;
          }
          case "nonoptional": {
            this.process(def.innerType, params);
            result.ref = def.innerType;
            break;
          }
          case "success": {
            const json = _json;
            json.type = "boolean";
            break;
          }
          case "default": {
            this.process(def.innerType, params);
            result.ref = def.innerType;
            _json.default = JSON.parse(JSON.stringify(def.defaultValue));
            break;
          }
          case "prefault": {
            this.process(def.innerType, params);
            result.ref = def.innerType;
            if (this.io === "input")
              _json._prefault = JSON.parse(JSON.stringify(def.defaultValue));
            break;
          }
          case "catch": {
            this.process(def.innerType, params);
            result.ref = def.innerType;
            let catchValue;
            try {
              catchValue = def.catchValue(void 0);
            } catch {
              throw new Error("Dynamic catch values are not supported in JSON Schema");
            }
            _json.default = catchValue;
            break;
          }
          case "nan": {
            if (this.unrepresentable === "throw") {
              throw new Error("NaN cannot be represented in JSON Schema");
            }
            break;
          }
          case "template_literal": {
            const json = _json;
            const pattern = schema._zod.pattern;
            if (!pattern)
              throw new Error("Pattern not found in template literal");
            json.type = "string";
            json.pattern = pattern.source;
            break;
          }
          case "pipe": {
            const innerType = this.io === "input" ? def.in._zod.def.type === "transform" ? def.out : def.in : def.out;
            this.process(innerType, params);
            result.ref = innerType;
            break;
          }
          case "readonly": {
            this.process(def.innerType, params);
            result.ref = def.innerType;
            _json.readOnly = true;
            break;
          }
          // passthrough types
          case "promise": {
            this.process(def.innerType, params);
            result.ref = def.innerType;
            break;
          }
          case "optional": {
            this.process(def.innerType, params);
            result.ref = def.innerType;
            break;
          }
          case "lazy": {
            const innerType = schema._zod.innerType;
            this.process(innerType, params);
            result.ref = innerType;
            break;
          }
          case "custom": {
            if (this.unrepresentable === "throw") {
              throw new Error("Custom types cannot be represented in JSON Schema");
            }
            break;
          }
          default: {
            def;
          }
        }
      }
    }
    const meta = this.metadataRegistry.get(schema);
    if (meta)
      Object.assign(result.schema, meta);
    if (this.io === "input" && isTransforming(schema)) {
      delete result.schema.examples;
      delete result.schema.default;
    }
    if (this.io === "input" && result.schema._prefault)
      (_a = result.schema).default ?? (_a.default = result.schema._prefault);
    delete result.schema._prefault;
    const _result = this.seen.get(schema);
    return _result.schema;
  }
  emit(schema, _params) {
    const params = {
      cycles: _params?.cycles ?? "ref",
      reused: _params?.reused ?? "inline",
      // unrepresentable: _params?.unrepresentable ?? "throw",
      // uri: _params?.uri ?? ((id) => `${id}`),
      external: _params?.external ?? void 0
    };
    const root = this.seen.get(schema);
    if (!root)
      throw new Error("Unprocessed schema. This is a bug in Zod.");
    const makeURI = (entry) => {
      const defsSegment = this.target === "draft-2020-12" ? "$defs" : "definitions";
      if (params.external) {
        const externalId = params.external.registry.get(entry[0])?.id;
        const uriGenerator = params.external.uri ?? ((id2) => id2);
        if (externalId) {
          return { ref: uriGenerator(externalId) };
        }
        const id = entry[1].defId ?? entry[1].schema.id ?? `schema${this.counter++}`;
        entry[1].defId = id;
        return { defId: id, ref: `${uriGenerator("__shared")}#/${defsSegment}/${id}` };
      }
      if (entry[1] === root) {
        return { ref: "#" };
      }
      const uriPrefix = `#`;
      const defUriPrefix = `${uriPrefix}/${defsSegment}/`;
      const defId = entry[1].schema.id ?? `__schema${this.counter++}`;
      return { defId, ref: defUriPrefix + defId };
    };
    const extractToDef = (entry) => {
      if (entry[1].schema.$ref) {
        return;
      }
      const seen = entry[1];
      const { ref, defId } = makeURI(entry);
      seen.def = { ...seen.schema };
      if (defId)
        seen.defId = defId;
      const schema2 = seen.schema;
      for (const key in schema2) {
        delete schema2[key];
      }
      schema2.$ref = ref;
    };
    if (params.cycles === "throw") {
      for (const entry of this.seen.entries()) {
        const seen = entry[1];
        if (seen.cycle) {
          throw new Error(`Cycle detected: #/${seen.cycle?.join("/")}/<root>

Set the \`cycles\` parameter to \`"ref"\` to resolve cyclical schemas with defs.`);
        }
      }
    }
    for (const entry of this.seen.entries()) {
      const seen = entry[1];
      if (schema === entry[0]) {
        extractToDef(entry);
        continue;
      }
      if (params.external) {
        const ext = params.external.registry.get(entry[0])?.id;
        if (schema !== entry[0] && ext) {
          extractToDef(entry);
          continue;
        }
      }
      const id = this.metadataRegistry.get(entry[0])?.id;
      if (id) {
        extractToDef(entry);
        continue;
      }
      if (seen.cycle) {
        extractToDef(entry);
        continue;
      }
      if (seen.count > 1) {
        if (params.reused === "ref") {
          extractToDef(entry);
          continue;
        }
      }
    }
    const flattenRef = (zodSchema, params2) => {
      const seen = this.seen.get(zodSchema);
      const schema2 = seen.def ?? seen.schema;
      const _cached = { ...schema2 };
      if (seen.ref === null) {
        return;
      }
      const ref = seen.ref;
      seen.ref = null;
      if (ref) {
        flattenRef(ref, params2);
        const refSchema = this.seen.get(ref).schema;
        if (refSchema.$ref && params2.target === "draft-7") {
          schema2.allOf = schema2.allOf ?? [];
          schema2.allOf.push(refSchema);
        } else {
          Object.assign(schema2, refSchema);
          Object.assign(schema2, _cached);
        }
      }
      if (!seen.isParent)
        this.override({
          zodSchema,
          jsonSchema: schema2,
          path: seen.path ?? []
        });
    };
    for (const entry of [...this.seen.entries()].reverse()) {
      flattenRef(entry[0], { target: this.target });
    }
    const result = {};
    if (this.target === "draft-2020-12") {
      result.$schema = "https://json-schema.org/draft/2020-12/schema";
    } else if (this.target === "draft-7") {
      result.$schema = "http://json-schema.org/draft-07/schema#";
    } else {
      console.warn(`Invalid target: ${this.target}`);
    }
    if (params.external?.uri) {
      const id = params.external.registry.get(schema)?.id;
      if (!id)
        throw new Error("Schema is missing an `id` property");
      result.$id = params.external.uri(id);
    }
    Object.assign(result, root.def);
    const defs = params.external?.defs ?? {};
    for (const entry of this.seen.entries()) {
      const seen = entry[1];
      if (seen.def && seen.defId) {
        defs[seen.defId] = seen.def;
      }
    }
    if (params.external) {
    } else {
      if (Object.keys(defs).length > 0) {
        if (this.target === "draft-2020-12") {
          result.$defs = defs;
        } else {
          result.definitions = defs;
        }
      }
    }
    try {
      return JSON.parse(JSON.stringify(result));
    } catch (_err) {
      throw new Error("Error converting schema to JSON.");
    }
  }
};
function toJSONSchema(input, _params) {
  if (input instanceof $ZodRegistry) {
    const gen2 = new JSONSchemaGenerator(_params);
    const defs = {};
    for (const entry of input._idmap.entries()) {
      const [_, schema] = entry;
      gen2.process(schema);
    }
    const schemas = {};
    const external = {
      registry: input,
      uri: _params?.uri,
      defs
    };
    for (const entry of input._idmap.entries()) {
      const [key, schema] = entry;
      schemas[key] = gen2.emit(schema, {
        ..._params,
        external
      });
    }
    if (Object.keys(defs).length > 0) {
      const defsSegment = gen2.target === "draft-2020-12" ? "$defs" : "definitions";
      schemas.__shared = {
        [defsSegment]: defs
      };
    }
    return { schemas };
  }
  const gen = new JSONSchemaGenerator(_params);
  gen.process(input);
  return gen.emit(input, _params);
}
function isTransforming(_schema, _ctx) {
  const ctx = _ctx ?? { seen: /* @__PURE__ */ new Set() };
  if (ctx.seen.has(_schema))
    return false;
  ctx.seen.add(_schema);
  const schema = _schema;
  const def = schema._zod.def;
  switch (def.type) {
    case "string":
    case "number":
    case "bigint":
    case "boolean":
    case "date":
    case "symbol":
    case "undefined":
    case "null":
    case "any":
    case "unknown":
    case "never":
    case "void":
    case "literal":
    case "enum":
    case "nan":
    case "file":
    case "template_literal":
      return false;
    case "array": {
      return isTransforming(def.element, ctx);
    }
    case "object": {
      for (const key in def.shape) {
        if (isTransforming(def.shape[key], ctx))
          return true;
      }
      return false;
    }
    case "union": {
      for (const option of def.options) {
        if (isTransforming(option, ctx))
          return true;
      }
      return false;
    }
    case "intersection": {
      return isTransforming(def.left, ctx) || isTransforming(def.right, ctx);
    }
    case "tuple": {
      for (const item of def.items) {
        if (isTransforming(item, ctx))
          return true;
      }
      if (def.rest && isTransforming(def.rest, ctx))
        return true;
      return false;
    }
    case "record": {
      return isTransforming(def.keyType, ctx) || isTransforming(def.valueType, ctx);
    }
    case "map": {
      return isTransforming(def.keyType, ctx) || isTransforming(def.valueType, ctx);
    }
    case "set": {
      return isTransforming(def.valueType, ctx);
    }
    // inner types
    case "promise":
    case "optional":
    case "nonoptional":
    case "nullable":
    case "readonly":
      return isTransforming(def.innerType, ctx);
    case "lazy":
      return isTransforming(def.getter(), ctx);
    case "default": {
      return isTransforming(def.innerType, ctx);
    }
    case "prefault": {
      return isTransforming(def.innerType, ctx);
    }
    case "custom": {
      return false;
    }
    case "transform": {
      return true;
    }
    case "pipe": {
      return isTransforming(def.in, ctx) || isTransforming(def.out, ctx);
    }
    case "success": {
      return false;
    }
    case "catch": {
      return false;
    }
    default:
      def;
  }
  throw new Error(`Unknown schema type: ${def.type}`);
}

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/mini/schemas.js
var ZodMiniType = /* @__PURE__ */ $constructor("ZodMiniType", (inst, def) => {
  if (!inst._zod)
    throw new Error("Uninitialized schema in ZodMiniType.");
  $ZodType.init(inst, def);
  inst.def = def;
  inst.parse = (data, params) => parse(inst, data, params, { callee: inst.parse });
  inst.safeParse = (data, params) => safeParse(inst, data, params);
  inst.parseAsync = async (data, params) => parseAsync(inst, data, params, { callee: inst.parseAsync });
  inst.safeParseAsync = async (data, params) => safeParseAsync(inst, data, params);
  inst.check = (...checks) => {
    return inst.clone(
      {
        ...def,
        checks: [
          ...def.checks ?? [],
          ...checks.map((ch) => typeof ch === "function" ? { _zod: { check: ch, def: { check: "custom" }, onattach: [] } } : ch)
        ]
      }
      // { parent: true }
    );
  };
  inst.clone = (_def, params) => clone(inst, _def, params);
  inst.brand = () => inst;
  inst.register = ((reg, meta) => {
    reg.add(inst, meta);
    return inst;
  });
});
var ZodMiniObject = /* @__PURE__ */ $constructor("ZodMiniObject", (inst, def) => {
  $ZodObject.init(inst, def);
  ZodMiniType.init(inst, def);
  util_exports.defineLazy(inst, "shape", () => def.shape);
});
function object(shape, params) {
  const def = {
    type: "object",
    get shape() {
      util_exports.assignProp(this, "shape", { ...shape });
      return this.shape;
    },
    ...util_exports.normalizeParams(params)
  };
  return new ZodMiniObject(def);
}

// node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@3.25.76/node_modules/@modelcontextprotocol/sdk/dist/esm/server/zod-compat.js
function isZ4Schema(s) {
  const schema = s;
  return !!schema._zod;
}
function objectFromShape(shape) {
  const values = Object.values(shape);
  if (values.length === 0)
    return object({});
  const allV4 = values.every(isZ4Schema);
  const allV3 = values.every((s) => !isZ4Schema(s));
  if (allV4)
    return object(shape);
  if (allV3)
    return objectType(shape);
  throw new Error("Mixed Zod versions detected in object shape.");
}
function safeParse2(schema, data) {
  if (isZ4Schema(schema)) {
    const result2 = safeParse(schema, data);
    return result2;
  }
  const v3Schema = schema;
  const result = v3Schema.safeParse(data);
  return result;
}
async function safeParseAsync2(schema, data) {
  if (isZ4Schema(schema)) {
    const result2 = await safeParseAsync(schema, data);
    return result2;
  }
  const v3Schema = schema;
  const result = await v3Schema.safeParseAsync(data);
  return result;
}
function getObjectShape(schema) {
  if (!schema)
    return void 0;
  let rawShape;
  if (isZ4Schema(schema)) {
    const v4Schema = schema;
    rawShape = v4Schema._zod?.def?.shape;
  } else {
    const v3Schema = schema;
    rawShape = v3Schema.shape;
  }
  if (!rawShape)
    return void 0;
  if (typeof rawShape === "function") {
    try {
      return rawShape();
    } catch {
      return void 0;
    }
  }
  return rawShape;
}
function normalizeObjectSchema(schema) {
  if (!schema)
    return void 0;
  if (typeof schema === "object") {
    const asV3 = schema;
    const asV4 = schema;
    if (!asV3._def && !asV4._zod) {
      const values = Object.values(schema);
      if (values.length > 0 && values.every((v) => typeof v === "object" && v !== null && (v._def !== void 0 || v._zod !== void 0 || typeof v.parse === "function"))) {
        return objectFromShape(schema);
      }
    }
  }
  if (isZ4Schema(schema)) {
    const v4Schema = schema;
    const def = v4Schema._zod?.def;
    if (def && (def.type === "object" || def.shape !== void 0)) {
      return schema;
    }
  } else {
    const v3Schema = schema;
    if (v3Schema.shape !== void 0) {
      return schema;
    }
  }
  return void 0;
}
function getDotPath(path) {
  if (path.length === 0) {
    return "object root";
  }
  return path.reduce((acc, seg, index) => {
    if (index === 0) {
      return String(seg);
    }
    if (typeof seg === "number") {
      return `${acc}[${seg}]`;
    }
    return `${acc}.${seg}`;
  }, "");
}
function getParseErrorMessage(error2) {
  if (error2 && typeof error2 === "object") {
    if ("issues" in error2 && Array.isArray(error2.issues) && error2.issues.length > 0) {
      return error2.issues.map((i) => {
        if (!i.path?.length) {
          return i.message;
        }
        return `${i.message} at ${getDotPath(i.path)}`;
      }).join("\n");
    }
    if ("message" in error2 && typeof error2.message === "string") {
      return error2.message;
    }
    try {
      return JSON.stringify(error2);
    } catch {
      return String(error2);
    }
  }
  return String(error2);
}
function getSchemaDescription(schema) {
  return schema.description;
}
function isSchemaOptional(schema) {
  if (isZ4Schema(schema)) {
    const v4Schema = schema;
    return v4Schema._zod?.def?.type === "optional";
  }
  const v3Schema = schema;
  if (typeof schema.isOptional === "function") {
    return schema.isOptional();
  }
  return v3Schema._def?.typeName === "ZodOptional";
}
function getLiteralValue(schema) {
  if (isZ4Schema(schema)) {
    const v4Schema = schema;
    const def2 = v4Schema._zod?.def;
    if (def2) {
      if (def2.value !== void 0)
        return def2.value;
      if (Array.isArray(def2.values) && def2.values.length > 0) {
        return def2.values[0];
      }
    }
  }
  const v3Schema = schema;
  const def = v3Schema._def;
  if (def) {
    if (def.value !== void 0)
      return def.value;
    if (Array.isArray(def.values) && def.values.length > 0) {
      return def.values[0];
    }
  }
  const directValue = schema.value;
  if (directValue !== void 0)
    return directValue;
  return void 0;
}

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/classic/iso.js
var iso_exports2 = {};
__export(iso_exports2, {
  ZodISODate: () => ZodISODate,
  ZodISODateTime: () => ZodISODateTime,
  ZodISODuration: () => ZodISODuration,
  ZodISOTime: () => ZodISOTime,
  date: () => date2,
  datetime: () => datetime2,
  duration: () => duration2,
  time: () => time2
});
var ZodISODateTime = /* @__PURE__ */ $constructor("ZodISODateTime", (inst, def) => {
  $ZodISODateTime.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function datetime2(params) {
  return _isoDateTime(ZodISODateTime, params);
}
var ZodISODate = /* @__PURE__ */ $constructor("ZodISODate", (inst, def) => {
  $ZodISODate.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function date2(params) {
  return _isoDate(ZodISODate, params);
}
var ZodISOTime = /* @__PURE__ */ $constructor("ZodISOTime", (inst, def) => {
  $ZodISOTime.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function time2(params) {
  return _isoTime(ZodISOTime, params);
}
var ZodISODuration = /* @__PURE__ */ $constructor("ZodISODuration", (inst, def) => {
  $ZodISODuration.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function duration2(params) {
  return _isoDuration(ZodISODuration, params);
}

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/classic/errors.js
var initializer2 = (inst, issues) => {
  $ZodError.init(inst, issues);
  inst.name = "ZodError";
  Object.defineProperties(inst, {
    format: {
      value: (mapper) => formatError(inst, mapper)
      // enumerable: false,
    },
    flatten: {
      value: (mapper) => flattenError(inst, mapper)
      // enumerable: false,
    },
    addIssue: {
      value: (issue2) => inst.issues.push(issue2)
      // enumerable: false,
    },
    addIssues: {
      value: (issues2) => inst.issues.push(...issues2)
      // enumerable: false,
    },
    isEmpty: {
      get() {
        return inst.issues.length === 0;
      }
      // enumerable: false,
    }
  });
};
var ZodError2 = $constructor("ZodError", initializer2);
var ZodRealError = $constructor("ZodError", initializer2, {
  Parent: Error
});

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/classic/parse.js
var parse2 = /* @__PURE__ */ _parse(ZodRealError);
var parseAsync2 = /* @__PURE__ */ _parseAsync(ZodRealError);
var safeParse3 = /* @__PURE__ */ _safeParse(ZodRealError);
var safeParseAsync3 = /* @__PURE__ */ _safeParseAsync(ZodRealError);

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/classic/schemas.js
var ZodType2 = /* @__PURE__ */ $constructor("ZodType", (inst, def) => {
  $ZodType.init(inst, def);
  inst.def = def;
  Object.defineProperty(inst, "_def", { value: def });
  inst.check = (...checks) => {
    return inst.clone(
      {
        ...def,
        checks: [
          ...def.checks ?? [],
          ...checks.map((ch) => typeof ch === "function" ? { _zod: { check: ch, def: { check: "custom" }, onattach: [] } } : ch)
        ]
      }
      // { parent: true }
    );
  };
  inst.clone = (def2, params) => clone(inst, def2, params);
  inst.brand = () => inst;
  inst.register = ((reg, meta) => {
    reg.add(inst, meta);
    return inst;
  });
  inst.parse = (data, params) => parse2(inst, data, params, { callee: inst.parse });
  inst.safeParse = (data, params) => safeParse3(inst, data, params);
  inst.parseAsync = async (data, params) => parseAsync2(inst, data, params, { callee: inst.parseAsync });
  inst.safeParseAsync = async (data, params) => safeParseAsync3(inst, data, params);
  inst.spa = inst.safeParseAsync;
  inst.refine = (check2, params) => inst.check(refine(check2, params));
  inst.superRefine = (refinement) => inst.check(superRefine(refinement));
  inst.overwrite = (fn) => inst.check(_overwrite(fn));
  inst.optional = () => optional(inst);
  inst.nullable = () => nullable(inst);
  inst.nullish = () => optional(nullable(inst));
  inst.nonoptional = (params) => nonoptional(inst, params);
  inst.array = () => array(inst);
  inst.or = (arg) => union([inst, arg]);
  inst.and = (arg) => intersection(inst, arg);
  inst.transform = (tx) => pipe(inst, transform(tx));
  inst.default = (def2) => _default(inst, def2);
  inst.prefault = (def2) => prefault(inst, def2);
  inst.catch = (params) => _catch(inst, params);
  inst.pipe = (target) => pipe(inst, target);
  inst.readonly = () => readonly(inst);
  inst.describe = (description) => {
    const cl = inst.clone();
    globalRegistry.add(cl, { description });
    return cl;
  };
  Object.defineProperty(inst, "description", {
    get() {
      return globalRegistry.get(inst)?.description;
    },
    configurable: true
  });
  inst.meta = (...args) => {
    if (args.length === 0) {
      return globalRegistry.get(inst);
    }
    const cl = inst.clone();
    globalRegistry.add(cl, args[0]);
    return cl;
  };
  inst.isOptional = () => inst.safeParse(void 0).success;
  inst.isNullable = () => inst.safeParse(null).success;
  return inst;
});
var _ZodString = /* @__PURE__ */ $constructor("_ZodString", (inst, def) => {
  $ZodString.init(inst, def);
  ZodType2.init(inst, def);
  const bag = inst._zod.bag;
  inst.format = bag.format ?? null;
  inst.minLength = bag.minimum ?? null;
  inst.maxLength = bag.maximum ?? null;
  inst.regex = (...args) => inst.check(_regex(...args));
  inst.includes = (...args) => inst.check(_includes(...args));
  inst.startsWith = (...args) => inst.check(_startsWith(...args));
  inst.endsWith = (...args) => inst.check(_endsWith(...args));
  inst.min = (...args) => inst.check(_minLength(...args));
  inst.max = (...args) => inst.check(_maxLength(...args));
  inst.length = (...args) => inst.check(_length(...args));
  inst.nonempty = (...args) => inst.check(_minLength(1, ...args));
  inst.lowercase = (params) => inst.check(_lowercase(params));
  inst.uppercase = (params) => inst.check(_uppercase(params));
  inst.trim = () => inst.check(_trim());
  inst.normalize = (...args) => inst.check(_normalize(...args));
  inst.toLowerCase = () => inst.check(_toLowerCase());
  inst.toUpperCase = () => inst.check(_toUpperCase());
});
var ZodString2 = /* @__PURE__ */ $constructor("ZodString", (inst, def) => {
  $ZodString.init(inst, def);
  _ZodString.init(inst, def);
  inst.email = (params) => inst.check(_email(ZodEmail, params));
  inst.url = (params) => inst.check(_url(ZodURL, params));
  inst.jwt = (params) => inst.check(_jwt(ZodJWT, params));
  inst.emoji = (params) => inst.check(_emoji2(ZodEmoji, params));
  inst.guid = (params) => inst.check(_guid(ZodGUID, params));
  inst.uuid = (params) => inst.check(_uuid(ZodUUID, params));
  inst.uuidv4 = (params) => inst.check(_uuidv4(ZodUUID, params));
  inst.uuidv6 = (params) => inst.check(_uuidv6(ZodUUID, params));
  inst.uuidv7 = (params) => inst.check(_uuidv7(ZodUUID, params));
  inst.nanoid = (params) => inst.check(_nanoid(ZodNanoID, params));
  inst.guid = (params) => inst.check(_guid(ZodGUID, params));
  inst.cuid = (params) => inst.check(_cuid(ZodCUID, params));
  inst.cuid2 = (params) => inst.check(_cuid2(ZodCUID2, params));
  inst.ulid = (params) => inst.check(_ulid(ZodULID, params));
  inst.base64 = (params) => inst.check(_base64(ZodBase64, params));
  inst.base64url = (params) => inst.check(_base64url(ZodBase64URL, params));
  inst.xid = (params) => inst.check(_xid(ZodXID, params));
  inst.ksuid = (params) => inst.check(_ksuid(ZodKSUID, params));
  inst.ipv4 = (params) => inst.check(_ipv4(ZodIPv4, params));
  inst.ipv6 = (params) => inst.check(_ipv6(ZodIPv6, params));
  inst.cidrv4 = (params) => inst.check(_cidrv4(ZodCIDRv4, params));
  inst.cidrv6 = (params) => inst.check(_cidrv6(ZodCIDRv6, params));
  inst.e164 = (params) => inst.check(_e164(ZodE164, params));
  inst.datetime = (params) => inst.check(datetime2(params));
  inst.date = (params) => inst.check(date2(params));
  inst.time = (params) => inst.check(time2(params));
  inst.duration = (params) => inst.check(duration2(params));
});
function string2(params) {
  return _string(ZodString2, params);
}
var ZodStringFormat = /* @__PURE__ */ $constructor("ZodStringFormat", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  _ZodString.init(inst, def);
});
var ZodEmail = /* @__PURE__ */ $constructor("ZodEmail", (inst, def) => {
  $ZodEmail.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodGUID = /* @__PURE__ */ $constructor("ZodGUID", (inst, def) => {
  $ZodGUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodUUID = /* @__PURE__ */ $constructor("ZodUUID", (inst, def) => {
  $ZodUUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodURL = /* @__PURE__ */ $constructor("ZodURL", (inst, def) => {
  $ZodURL.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodEmoji = /* @__PURE__ */ $constructor("ZodEmoji", (inst, def) => {
  $ZodEmoji.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodNanoID = /* @__PURE__ */ $constructor("ZodNanoID", (inst, def) => {
  $ZodNanoID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCUID = /* @__PURE__ */ $constructor("ZodCUID", (inst, def) => {
  $ZodCUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCUID2 = /* @__PURE__ */ $constructor("ZodCUID2", (inst, def) => {
  $ZodCUID2.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodULID = /* @__PURE__ */ $constructor("ZodULID", (inst, def) => {
  $ZodULID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodXID = /* @__PURE__ */ $constructor("ZodXID", (inst, def) => {
  $ZodXID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodKSUID = /* @__PURE__ */ $constructor("ZodKSUID", (inst, def) => {
  $ZodKSUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodIPv4 = /* @__PURE__ */ $constructor("ZodIPv4", (inst, def) => {
  $ZodIPv4.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodIPv6 = /* @__PURE__ */ $constructor("ZodIPv6", (inst, def) => {
  $ZodIPv6.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCIDRv4 = /* @__PURE__ */ $constructor("ZodCIDRv4", (inst, def) => {
  $ZodCIDRv4.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCIDRv6 = /* @__PURE__ */ $constructor("ZodCIDRv6", (inst, def) => {
  $ZodCIDRv6.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodBase64 = /* @__PURE__ */ $constructor("ZodBase64", (inst, def) => {
  $ZodBase64.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodBase64URL = /* @__PURE__ */ $constructor("ZodBase64URL", (inst, def) => {
  $ZodBase64URL.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodE164 = /* @__PURE__ */ $constructor("ZodE164", (inst, def) => {
  $ZodE164.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodJWT = /* @__PURE__ */ $constructor("ZodJWT", (inst, def) => {
  $ZodJWT.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodNumber2 = /* @__PURE__ */ $constructor("ZodNumber", (inst, def) => {
  $ZodNumber.init(inst, def);
  ZodType2.init(inst, def);
  inst.gt = (value, params) => inst.check(_gt(value, params));
  inst.gte = (value, params) => inst.check(_gte(value, params));
  inst.min = (value, params) => inst.check(_gte(value, params));
  inst.lt = (value, params) => inst.check(_lt(value, params));
  inst.lte = (value, params) => inst.check(_lte(value, params));
  inst.max = (value, params) => inst.check(_lte(value, params));
  inst.int = (params) => inst.check(int(params));
  inst.safe = (params) => inst.check(int(params));
  inst.positive = (params) => inst.check(_gt(0, params));
  inst.nonnegative = (params) => inst.check(_gte(0, params));
  inst.negative = (params) => inst.check(_lt(0, params));
  inst.nonpositive = (params) => inst.check(_lte(0, params));
  inst.multipleOf = (value, params) => inst.check(_multipleOf(value, params));
  inst.step = (value, params) => inst.check(_multipleOf(value, params));
  inst.finite = () => inst;
  const bag = inst._zod.bag;
  inst.minValue = Math.max(bag.minimum ?? Number.NEGATIVE_INFINITY, bag.exclusiveMinimum ?? Number.NEGATIVE_INFINITY) ?? null;
  inst.maxValue = Math.min(bag.maximum ?? Number.POSITIVE_INFINITY, bag.exclusiveMaximum ?? Number.POSITIVE_INFINITY) ?? null;
  inst.isInt = (bag.format ?? "").includes("int") || Number.isSafeInteger(bag.multipleOf ?? 0.5);
  inst.isFinite = true;
  inst.format = bag.format ?? null;
});
function number2(params) {
  return _number(ZodNumber2, params);
}
var ZodNumberFormat = /* @__PURE__ */ $constructor("ZodNumberFormat", (inst, def) => {
  $ZodNumberFormat.init(inst, def);
  ZodNumber2.init(inst, def);
});
function int(params) {
  return _int(ZodNumberFormat, params);
}
var ZodBoolean2 = /* @__PURE__ */ $constructor("ZodBoolean", (inst, def) => {
  $ZodBoolean.init(inst, def);
  ZodType2.init(inst, def);
});
function boolean2(params) {
  return _boolean(ZodBoolean2, params);
}
var ZodNull2 = /* @__PURE__ */ $constructor("ZodNull", (inst, def) => {
  $ZodNull.init(inst, def);
  ZodType2.init(inst, def);
});
function _null3(params) {
  return _null2(ZodNull2, params);
}
var ZodUnknown2 = /* @__PURE__ */ $constructor("ZodUnknown", (inst, def) => {
  $ZodUnknown.init(inst, def);
  ZodType2.init(inst, def);
});
function unknown() {
  return _unknown(ZodUnknown2);
}
var ZodNever2 = /* @__PURE__ */ $constructor("ZodNever", (inst, def) => {
  $ZodNever.init(inst, def);
  ZodType2.init(inst, def);
});
function never(params) {
  return _never(ZodNever2, params);
}
var ZodArray2 = /* @__PURE__ */ $constructor("ZodArray", (inst, def) => {
  $ZodArray.init(inst, def);
  ZodType2.init(inst, def);
  inst.element = def.element;
  inst.min = (minLength, params) => inst.check(_minLength(minLength, params));
  inst.nonempty = (params) => inst.check(_minLength(1, params));
  inst.max = (maxLength, params) => inst.check(_maxLength(maxLength, params));
  inst.length = (len, params) => inst.check(_length(len, params));
  inst.unwrap = () => inst.element;
});
function array(element, params) {
  return _array(ZodArray2, element, params);
}
var ZodObject2 = /* @__PURE__ */ $constructor("ZodObject", (inst, def) => {
  $ZodObject.init(inst, def);
  ZodType2.init(inst, def);
  util_exports.defineLazy(inst, "shape", () => def.shape);
  inst.keyof = () => _enum(Object.keys(inst._zod.def.shape));
  inst.catchall = (catchall) => inst.clone({ ...inst._zod.def, catchall });
  inst.passthrough = () => inst.clone({ ...inst._zod.def, catchall: unknown() });
  inst.loose = () => inst.clone({ ...inst._zod.def, catchall: unknown() });
  inst.strict = () => inst.clone({ ...inst._zod.def, catchall: never() });
  inst.strip = () => inst.clone({ ...inst._zod.def, catchall: void 0 });
  inst.extend = (incoming) => {
    return util_exports.extend(inst, incoming);
  };
  inst.merge = (other) => util_exports.merge(inst, other);
  inst.pick = (mask) => util_exports.pick(inst, mask);
  inst.omit = (mask) => util_exports.omit(inst, mask);
  inst.partial = (...args) => util_exports.partial(ZodOptional2, inst, args[0]);
  inst.required = (...args) => util_exports.required(ZodNonOptional, inst, args[0]);
});
function object2(shape, params) {
  const def = {
    type: "object",
    get shape() {
      util_exports.assignProp(this, "shape", { ...shape });
      return this.shape;
    },
    ...util_exports.normalizeParams(params)
  };
  return new ZodObject2(def);
}
function looseObject(shape, params) {
  return new ZodObject2({
    type: "object",
    get shape() {
      util_exports.assignProp(this, "shape", { ...shape });
      return this.shape;
    },
    catchall: unknown(),
    ...util_exports.normalizeParams(params)
  });
}
var ZodUnion2 = /* @__PURE__ */ $constructor("ZodUnion", (inst, def) => {
  $ZodUnion.init(inst, def);
  ZodType2.init(inst, def);
  inst.options = def.options;
});
function union(options, params) {
  return new ZodUnion2({
    type: "union",
    options,
    ...util_exports.normalizeParams(params)
  });
}
var ZodDiscriminatedUnion2 = /* @__PURE__ */ $constructor("ZodDiscriminatedUnion", (inst, def) => {
  ZodUnion2.init(inst, def);
  $ZodDiscriminatedUnion.init(inst, def);
});
function discriminatedUnion(discriminator, options, params) {
  return new ZodDiscriminatedUnion2({
    type: "union",
    options,
    discriminator,
    ...util_exports.normalizeParams(params)
  });
}
var ZodIntersection2 = /* @__PURE__ */ $constructor("ZodIntersection", (inst, def) => {
  $ZodIntersection.init(inst, def);
  ZodType2.init(inst, def);
});
function intersection(left, right) {
  return new ZodIntersection2({
    type: "intersection",
    left,
    right
  });
}
var ZodRecord2 = /* @__PURE__ */ $constructor("ZodRecord", (inst, def) => {
  $ZodRecord.init(inst, def);
  ZodType2.init(inst, def);
  inst.keyType = def.keyType;
  inst.valueType = def.valueType;
});
function record(keyType, valueType, params) {
  return new ZodRecord2({
    type: "record",
    keyType,
    valueType,
    ...util_exports.normalizeParams(params)
  });
}
var ZodEnum2 = /* @__PURE__ */ $constructor("ZodEnum", (inst, def) => {
  $ZodEnum.init(inst, def);
  ZodType2.init(inst, def);
  inst.enum = def.entries;
  inst.options = Object.values(def.entries);
  const keys = new Set(Object.keys(def.entries));
  inst.extract = (values, params) => {
    const newEntries = {};
    for (const value of values) {
      if (keys.has(value)) {
        newEntries[value] = def.entries[value];
      } else
        throw new Error(`Key ${value} not found in enum`);
    }
    return new ZodEnum2({
      ...def,
      checks: [],
      ...util_exports.normalizeParams(params),
      entries: newEntries
    });
  };
  inst.exclude = (values, params) => {
    const newEntries = { ...def.entries };
    for (const value of values) {
      if (keys.has(value)) {
        delete newEntries[value];
      } else
        throw new Error(`Key ${value} not found in enum`);
    }
    return new ZodEnum2({
      ...def,
      checks: [],
      ...util_exports.normalizeParams(params),
      entries: newEntries
    });
  };
});
function _enum(values, params) {
  const entries = Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values;
  return new ZodEnum2({
    type: "enum",
    entries,
    ...util_exports.normalizeParams(params)
  });
}
var ZodLiteral2 = /* @__PURE__ */ $constructor("ZodLiteral", (inst, def) => {
  $ZodLiteral.init(inst, def);
  ZodType2.init(inst, def);
  inst.values = new Set(def.values);
  Object.defineProperty(inst, "value", {
    get() {
      if (def.values.length > 1) {
        throw new Error("This schema contains multiple valid literal values. Use `.values` instead.");
      }
      return def.values[0];
    }
  });
});
function literal(value, params) {
  return new ZodLiteral2({
    type: "literal",
    values: Array.isArray(value) ? value : [value],
    ...util_exports.normalizeParams(params)
  });
}
var ZodTransform = /* @__PURE__ */ $constructor("ZodTransform", (inst, def) => {
  $ZodTransform.init(inst, def);
  ZodType2.init(inst, def);
  inst._zod.parse = (payload, _ctx) => {
    payload.addIssue = (issue2) => {
      if (typeof issue2 === "string") {
        payload.issues.push(util_exports.issue(issue2, payload.value, def));
      } else {
        const _issue = issue2;
        if (_issue.fatal)
          _issue.continue = false;
        _issue.code ?? (_issue.code = "custom");
        _issue.input ?? (_issue.input = payload.value);
        _issue.inst ?? (_issue.inst = inst);
        _issue.continue ?? (_issue.continue = true);
        payload.issues.push(util_exports.issue(_issue));
      }
    };
    const output = def.transform(payload.value, payload);
    if (output instanceof Promise) {
      return output.then((output2) => {
        payload.value = output2;
        return payload;
      });
    }
    payload.value = output;
    return payload;
  };
});
function transform(fn) {
  return new ZodTransform({
    type: "transform",
    transform: fn
  });
}
var ZodOptional2 = /* @__PURE__ */ $constructor("ZodOptional", (inst, def) => {
  $ZodOptional.init(inst, def);
  ZodType2.init(inst, def);
  inst.unwrap = () => inst._zod.def.innerType;
});
function optional(innerType) {
  return new ZodOptional2({
    type: "optional",
    innerType
  });
}
var ZodNullable2 = /* @__PURE__ */ $constructor("ZodNullable", (inst, def) => {
  $ZodNullable.init(inst, def);
  ZodType2.init(inst, def);
  inst.unwrap = () => inst._zod.def.innerType;
});
function nullable(innerType) {
  return new ZodNullable2({
    type: "nullable",
    innerType
  });
}
var ZodDefault2 = /* @__PURE__ */ $constructor("ZodDefault", (inst, def) => {
  $ZodDefault.init(inst, def);
  ZodType2.init(inst, def);
  inst.unwrap = () => inst._zod.def.innerType;
  inst.removeDefault = inst.unwrap;
});
function _default(innerType, defaultValue) {
  return new ZodDefault2({
    type: "default",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : defaultValue;
    }
  });
}
var ZodPrefault = /* @__PURE__ */ $constructor("ZodPrefault", (inst, def) => {
  $ZodPrefault.init(inst, def);
  ZodType2.init(inst, def);
  inst.unwrap = () => inst._zod.def.innerType;
});
function prefault(innerType, defaultValue) {
  return new ZodPrefault({
    type: "prefault",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : defaultValue;
    }
  });
}
var ZodNonOptional = /* @__PURE__ */ $constructor("ZodNonOptional", (inst, def) => {
  $ZodNonOptional.init(inst, def);
  ZodType2.init(inst, def);
  inst.unwrap = () => inst._zod.def.innerType;
});
function nonoptional(innerType, params) {
  return new ZodNonOptional({
    type: "nonoptional",
    innerType,
    ...util_exports.normalizeParams(params)
  });
}
var ZodCatch2 = /* @__PURE__ */ $constructor("ZodCatch", (inst, def) => {
  $ZodCatch.init(inst, def);
  ZodType2.init(inst, def);
  inst.unwrap = () => inst._zod.def.innerType;
  inst.removeCatch = inst.unwrap;
});
function _catch(innerType, catchValue) {
  return new ZodCatch2({
    type: "catch",
    innerType,
    catchValue: typeof catchValue === "function" ? catchValue : () => catchValue
  });
}
var ZodPipe = /* @__PURE__ */ $constructor("ZodPipe", (inst, def) => {
  $ZodPipe.init(inst, def);
  ZodType2.init(inst, def);
  inst.in = def.in;
  inst.out = def.out;
});
function pipe(in_, out) {
  return new ZodPipe({
    type: "pipe",
    in: in_,
    out
    // ...util.normalizeParams(params),
  });
}
var ZodReadonly2 = /* @__PURE__ */ $constructor("ZodReadonly", (inst, def) => {
  $ZodReadonly.init(inst, def);
  ZodType2.init(inst, def);
});
function readonly(innerType) {
  return new ZodReadonly2({
    type: "readonly",
    innerType
  });
}
var ZodCustom = /* @__PURE__ */ $constructor("ZodCustom", (inst, def) => {
  $ZodCustom.init(inst, def);
  ZodType2.init(inst, def);
});
function check(fn) {
  const ch = new $ZodCheck({
    check: "custom"
    // ...util.normalizeParams(params),
  });
  ch._zod.check = fn;
  return ch;
}
function custom2(fn, _params) {
  return _custom(ZodCustom, fn ?? (() => true), _params);
}
function refine(fn, _params = {}) {
  return _refine(ZodCustom, fn, _params);
}
function superRefine(fn) {
  const ch = check((payload) => {
    payload.addIssue = (issue2) => {
      if (typeof issue2 === "string") {
        payload.issues.push(util_exports.issue(issue2, payload.value, ch._zod.def));
      } else {
        const _issue = issue2;
        if (_issue.fatal)
          _issue.continue = false;
        _issue.code ?? (_issue.code = "custom");
        _issue.input ?? (_issue.input = payload.value);
        _issue.inst ?? (_issue.inst = ch);
        _issue.continue ?? (_issue.continue = !ch._zod.def.abort);
        payload.issues.push(util_exports.issue(_issue));
      }
    };
    return fn(payload.value, payload);
  });
  return ch;
}
function preprocess(fn, schema) {
  return pipe(transform(fn), schema);
}

// node_modules/.pnpm/zod@3.25.76/node_modules/zod/v4/classic/external.js
config(en_default2());

// node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@3.25.76/node_modules/@modelcontextprotocol/sdk/dist/esm/types.js
var LATEST_PROTOCOL_VERSION = "2025-11-25";
var SUPPORTED_PROTOCOL_VERSIONS = [LATEST_PROTOCOL_VERSION, "2025-06-18", "2025-03-26", "2024-11-05", "2024-10-07"];
var RELATED_TASK_META_KEY = "io.modelcontextprotocol/related-task";
var JSONRPC_VERSION = "2.0";
var AssertObjectSchema = custom2((v) => v !== null && (typeof v === "object" || typeof v === "function"));
var ProgressTokenSchema = union([string2(), number2().int()]);
var CursorSchema = string2();
var TaskCreationParamsSchema = looseObject({
  /**
   * Requested duration in milliseconds to retain task from creation.
   */
  ttl: number2().optional(),
  /**
   * Time in milliseconds to wait between task status requests.
   */
  pollInterval: number2().optional()
});
var TaskMetadataSchema = object2({
  ttl: number2().optional()
});
var RelatedTaskMetadataSchema = object2({
  taskId: string2()
});
var RequestMetaSchema = looseObject({
  /**
   * If specified, the caller is requesting out-of-band progress notifications for this request (as represented by notifications/progress). The value of this parameter is an opaque token that will be attached to any subsequent notifications. The receiver is not obligated to provide these notifications.
   */
  progressToken: ProgressTokenSchema.optional(),
  /**
   * If specified, this request is related to the provided task.
   */
  [RELATED_TASK_META_KEY]: RelatedTaskMetadataSchema.optional()
});
var BaseRequestParamsSchema = object2({
  /**
   * See [General fields: `_meta`](/specification/draft/basic/index#meta) for notes on `_meta` usage.
   */
  _meta: RequestMetaSchema.optional()
});
var TaskAugmentedRequestParamsSchema = BaseRequestParamsSchema.extend({
  /**
   * If specified, the caller is requesting task-augmented execution for this request.
   * The request will return a CreateTaskResult immediately, and the actual result can be
   * retrieved later via tasks/result.
   *
   * Task augmentation is subject to capability negotiation - receivers MUST declare support
   * for task augmentation of specific request types in their capabilities.
   */
  task: TaskMetadataSchema.optional()
});
var isTaskAugmentedRequestParams = (value) => TaskAugmentedRequestParamsSchema.safeParse(value).success;
var RequestSchema = object2({
  method: string2(),
  params: BaseRequestParamsSchema.loose().optional()
});
var NotificationsParamsSchema = object2({
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: RequestMetaSchema.optional()
});
var NotificationSchema = object2({
  method: string2(),
  params: NotificationsParamsSchema.loose().optional()
});
var ResultSchema = looseObject({
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: RequestMetaSchema.optional()
});
var RequestIdSchema = union([string2(), number2().int()]);
var JSONRPCRequestSchema = object2({
  jsonrpc: literal(JSONRPC_VERSION),
  id: RequestIdSchema,
  ...RequestSchema.shape
}).strict();
var isJSONRPCRequest = (value) => JSONRPCRequestSchema.safeParse(value).success;
var JSONRPCNotificationSchema = object2({
  jsonrpc: literal(JSONRPC_VERSION),
  ...NotificationSchema.shape
}).strict();
var isJSONRPCNotification = (value) => JSONRPCNotificationSchema.safeParse(value).success;
var JSONRPCResultResponseSchema = object2({
  jsonrpc: literal(JSONRPC_VERSION),
  id: RequestIdSchema,
  result: ResultSchema
}).strict();
var isJSONRPCResultResponse = (value) => JSONRPCResultResponseSchema.safeParse(value).success;
var ErrorCode;
(function(ErrorCode2) {
  ErrorCode2[ErrorCode2["ConnectionClosed"] = -32e3] = "ConnectionClosed";
  ErrorCode2[ErrorCode2["RequestTimeout"] = -32001] = "RequestTimeout";
  ErrorCode2[ErrorCode2["ParseError"] = -32700] = "ParseError";
  ErrorCode2[ErrorCode2["InvalidRequest"] = -32600] = "InvalidRequest";
  ErrorCode2[ErrorCode2["MethodNotFound"] = -32601] = "MethodNotFound";
  ErrorCode2[ErrorCode2["InvalidParams"] = -32602] = "InvalidParams";
  ErrorCode2[ErrorCode2["InternalError"] = -32603] = "InternalError";
  ErrorCode2[ErrorCode2["UrlElicitationRequired"] = -32042] = "UrlElicitationRequired";
})(ErrorCode || (ErrorCode = {}));
var JSONRPCErrorResponseSchema = object2({
  jsonrpc: literal(JSONRPC_VERSION),
  id: RequestIdSchema.optional(),
  error: object2({
    /**
     * The error type that occurred.
     */
    code: number2().int(),
    /**
     * A short description of the error. The message SHOULD be limited to a concise single sentence.
     */
    message: string2(),
    /**
     * Additional information about the error. The value of this member is defined by the sender (e.g. detailed error information, nested errors etc.).
     */
    data: unknown().optional()
  })
}).strict();
var isJSONRPCErrorResponse = (value) => JSONRPCErrorResponseSchema.safeParse(value).success;
var JSONRPCMessageSchema = union([
  JSONRPCRequestSchema,
  JSONRPCNotificationSchema,
  JSONRPCResultResponseSchema,
  JSONRPCErrorResponseSchema
]);
var JSONRPCResponseSchema = union([JSONRPCResultResponseSchema, JSONRPCErrorResponseSchema]);
var EmptyResultSchema = ResultSchema.strict();
var CancelledNotificationParamsSchema = NotificationsParamsSchema.extend({
  /**
   * The ID of the request to cancel.
   *
   * This MUST correspond to the ID of a request previously issued in the same direction.
   */
  requestId: RequestIdSchema.optional(),
  /**
   * An optional string describing the reason for the cancellation. This MAY be logged or presented to the user.
   */
  reason: string2().optional()
});
var CancelledNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/cancelled"),
  params: CancelledNotificationParamsSchema
});
var IconSchema = object2({
  /**
   * URL or data URI for the icon.
   */
  src: string2(),
  /**
   * Optional MIME type for the icon.
   */
  mimeType: string2().optional(),
  /**
   * Optional array of strings that specify sizes at which the icon can be used.
   * Each string should be in WxH format (e.g., `"48x48"`, `"96x96"`) or `"any"` for scalable formats like SVG.
   *
   * If not provided, the client should assume that the icon can be used at any size.
   */
  sizes: array(string2()).optional(),
  /**
   * Optional specifier for the theme this icon is designed for. `light` indicates
   * the icon is designed to be used with a light background, and `dark` indicates
   * the icon is designed to be used with a dark background.
   *
   * If not provided, the client should assume the icon can be used with any theme.
   */
  theme: _enum(["light", "dark"]).optional()
});
var IconsSchema = object2({
  /**
   * Optional set of sized icons that the client can display in a user interface.
   *
   * Clients that support rendering icons MUST support at least the following MIME types:
   * - `image/png` - PNG images (safe, universal compatibility)
   * - `image/jpeg` (and `image/jpg`) - JPEG images (safe, universal compatibility)
   *
   * Clients that support rendering icons SHOULD also support:
   * - `image/svg+xml` - SVG images (scalable but requires security precautions)
   * - `image/webp` - WebP images (modern, efficient format)
   */
  icons: array(IconSchema).optional()
});
var BaseMetadataSchema = object2({
  /** Intended for programmatic or logical use, but used as a display name in past specs or fallback */
  name: string2(),
  /**
   * Intended for UI and end-user contexts — optimized to be human-readable and easily understood,
   * even by those unfamiliar with domain-specific terminology.
   *
   * If not provided, the name should be used for display (except for Tool,
   * where `annotations.title` should be given precedence over using `name`,
   * if present).
   */
  title: string2().optional()
});
var ImplementationSchema = BaseMetadataSchema.extend({
  ...BaseMetadataSchema.shape,
  ...IconsSchema.shape,
  version: string2(),
  /**
   * An optional URL of the website for this implementation.
   */
  websiteUrl: string2().optional(),
  /**
   * An optional human-readable description of what this implementation does.
   *
   * This can be used by clients or servers to provide context about their purpose
   * and capabilities. For example, a server might describe the types of resources
   * or tools it provides, while a client might describe its intended use case.
   */
  description: string2().optional()
});
var FormElicitationCapabilitySchema = intersection(object2({
  applyDefaults: boolean2().optional()
}), record(string2(), unknown()));
var ElicitationCapabilitySchema = preprocess((value) => {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    if (Object.keys(value).length === 0) {
      return { form: {} };
    }
  }
  return value;
}, intersection(object2({
  form: FormElicitationCapabilitySchema.optional(),
  url: AssertObjectSchema.optional()
}), record(string2(), unknown()).optional()));
var ClientTasksCapabilitySchema = looseObject({
  /**
   * Present if the client supports listing tasks.
   */
  list: AssertObjectSchema.optional(),
  /**
   * Present if the client supports cancelling tasks.
   */
  cancel: AssertObjectSchema.optional(),
  /**
   * Capabilities for task creation on specific request types.
   */
  requests: looseObject({
    /**
     * Task support for sampling requests.
     */
    sampling: looseObject({
      createMessage: AssertObjectSchema.optional()
    }).optional(),
    /**
     * Task support for elicitation requests.
     */
    elicitation: looseObject({
      create: AssertObjectSchema.optional()
    }).optional()
  }).optional()
});
var ServerTasksCapabilitySchema = looseObject({
  /**
   * Present if the server supports listing tasks.
   */
  list: AssertObjectSchema.optional(),
  /**
   * Present if the server supports cancelling tasks.
   */
  cancel: AssertObjectSchema.optional(),
  /**
   * Capabilities for task creation on specific request types.
   */
  requests: looseObject({
    /**
     * Task support for tool requests.
     */
    tools: looseObject({
      call: AssertObjectSchema.optional()
    }).optional()
  }).optional()
});
var ClientCapabilitiesSchema = object2({
  /**
   * Experimental, non-standard capabilities that the client supports.
   */
  experimental: record(string2(), AssertObjectSchema).optional(),
  /**
   * Present if the client supports sampling from an LLM.
   */
  sampling: object2({
    /**
     * Present if the client supports context inclusion via includeContext parameter.
     * If not declared, servers SHOULD only use `includeContext: "none"` (or omit it).
     */
    context: AssertObjectSchema.optional(),
    /**
     * Present if the client supports tool use via tools and toolChoice parameters.
     */
    tools: AssertObjectSchema.optional()
  }).optional(),
  /**
   * Present if the client supports eliciting user input.
   */
  elicitation: ElicitationCapabilitySchema.optional(),
  /**
   * Present if the client supports listing roots.
   */
  roots: object2({
    /**
     * Whether the client supports issuing notifications for changes to the roots list.
     */
    listChanged: boolean2().optional()
  }).optional(),
  /**
   * Present if the client supports task creation.
   */
  tasks: ClientTasksCapabilitySchema.optional(),
  /**
   * Extensions that the client supports. Keys are extension identifiers (vendor-prefix/extension-name).
   */
  extensions: record(string2(), AssertObjectSchema).optional()
});
var InitializeRequestParamsSchema = BaseRequestParamsSchema.extend({
  /**
   * The latest version of the Model Context Protocol that the client supports. The client MAY decide to support older versions as well.
   */
  protocolVersion: string2(),
  capabilities: ClientCapabilitiesSchema,
  clientInfo: ImplementationSchema
});
var InitializeRequestSchema = RequestSchema.extend({
  method: literal("initialize"),
  params: InitializeRequestParamsSchema
});
var ServerCapabilitiesSchema = object2({
  /**
   * Experimental, non-standard capabilities that the server supports.
   */
  experimental: record(string2(), AssertObjectSchema).optional(),
  /**
   * Present if the server supports sending log messages to the client.
   */
  logging: AssertObjectSchema.optional(),
  /**
   * Present if the server supports sending completions to the client.
   */
  completions: AssertObjectSchema.optional(),
  /**
   * Present if the server offers any prompt templates.
   */
  prompts: object2({
    /**
     * Whether this server supports issuing notifications for changes to the prompt list.
     */
    listChanged: boolean2().optional()
  }).optional(),
  /**
   * Present if the server offers any resources to read.
   */
  resources: object2({
    /**
     * Whether this server supports clients subscribing to resource updates.
     */
    subscribe: boolean2().optional(),
    /**
     * Whether this server supports issuing notifications for changes to the resource list.
     */
    listChanged: boolean2().optional()
  }).optional(),
  /**
   * Present if the server offers any tools to call.
   */
  tools: object2({
    /**
     * Whether this server supports issuing notifications for changes to the tool list.
     */
    listChanged: boolean2().optional()
  }).optional(),
  /**
   * Present if the server supports task creation.
   */
  tasks: ServerTasksCapabilitySchema.optional(),
  /**
   * Extensions that the server supports. Keys are extension identifiers (vendor-prefix/extension-name).
   */
  extensions: record(string2(), AssertObjectSchema).optional()
});
var InitializeResultSchema = ResultSchema.extend({
  /**
   * The version of the Model Context Protocol that the server wants to use. This may not match the version that the client requested. If the client cannot support this version, it MUST disconnect.
   */
  protocolVersion: string2(),
  capabilities: ServerCapabilitiesSchema,
  serverInfo: ImplementationSchema,
  /**
   * Instructions describing how to use the server and its features.
   *
   * This can be used by clients to improve the LLM's understanding of available tools, resources, etc. It can be thought of like a "hint" to the model. For example, this information MAY be added to the system prompt.
   */
  instructions: string2().optional()
});
var InitializedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/initialized"),
  params: NotificationsParamsSchema.optional()
});
var PingRequestSchema = RequestSchema.extend({
  method: literal("ping"),
  params: BaseRequestParamsSchema.optional()
});
var ProgressSchema = object2({
  /**
   * The progress thus far. This should increase every time progress is made, even if the total is unknown.
   */
  progress: number2(),
  /**
   * Total number of items to process (or total progress required), if known.
   */
  total: optional(number2()),
  /**
   * An optional message describing the current progress.
   */
  message: optional(string2())
});
var ProgressNotificationParamsSchema = object2({
  ...NotificationsParamsSchema.shape,
  ...ProgressSchema.shape,
  /**
   * The progress token which was given in the initial request, used to associate this notification with the request that is proceeding.
   */
  progressToken: ProgressTokenSchema
});
var ProgressNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/progress"),
  params: ProgressNotificationParamsSchema
});
var PaginatedRequestParamsSchema = BaseRequestParamsSchema.extend({
  /**
   * An opaque token representing the current pagination position.
   * If provided, the server should return results starting after this cursor.
   */
  cursor: CursorSchema.optional()
});
var PaginatedRequestSchema = RequestSchema.extend({
  params: PaginatedRequestParamsSchema.optional()
});
var PaginatedResultSchema = ResultSchema.extend({
  /**
   * An opaque token representing the pagination position after the last returned result.
   * If present, there may be more results available.
   */
  nextCursor: CursorSchema.optional()
});
var TaskStatusSchema = _enum(["working", "input_required", "completed", "failed", "cancelled"]);
var TaskSchema = object2({
  taskId: string2(),
  status: TaskStatusSchema,
  /**
   * Time in milliseconds to keep task results available after completion.
   * If null, the task has unlimited lifetime until manually cleaned up.
   */
  ttl: union([number2(), _null3()]),
  /**
   * ISO 8601 timestamp when the task was created.
   */
  createdAt: string2(),
  /**
   * ISO 8601 timestamp when the task was last updated.
   */
  lastUpdatedAt: string2(),
  pollInterval: optional(number2()),
  /**
   * Optional diagnostic message for failed tasks or other status information.
   */
  statusMessage: optional(string2())
});
var CreateTaskResultSchema = ResultSchema.extend({
  task: TaskSchema
});
var TaskStatusNotificationParamsSchema = NotificationsParamsSchema.merge(TaskSchema);
var TaskStatusNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/tasks/status"),
  params: TaskStatusNotificationParamsSchema
});
var GetTaskRequestSchema = RequestSchema.extend({
  method: literal("tasks/get"),
  params: BaseRequestParamsSchema.extend({
    taskId: string2()
  })
});
var GetTaskResultSchema = ResultSchema.merge(TaskSchema);
var GetTaskPayloadRequestSchema = RequestSchema.extend({
  method: literal("tasks/result"),
  params: BaseRequestParamsSchema.extend({
    taskId: string2()
  })
});
var GetTaskPayloadResultSchema = ResultSchema.loose();
var ListTasksRequestSchema = PaginatedRequestSchema.extend({
  method: literal("tasks/list")
});
var ListTasksResultSchema = PaginatedResultSchema.extend({
  tasks: array(TaskSchema)
});
var CancelTaskRequestSchema = RequestSchema.extend({
  method: literal("tasks/cancel"),
  params: BaseRequestParamsSchema.extend({
    taskId: string2()
  })
});
var CancelTaskResultSchema = ResultSchema.merge(TaskSchema);
var ResourceContentsSchema = object2({
  /**
   * The URI of this resource.
   */
  uri: string2(),
  /**
   * The MIME type of this resource, if known.
   */
  mimeType: optional(string2()),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var TextResourceContentsSchema = ResourceContentsSchema.extend({
  /**
   * The text of the item. This must only be set if the item can actually be represented as text (not binary data).
   */
  text: string2()
});
var Base64Schema = string2().refine((val) => {
  try {
    atob(val);
    return true;
  } catch {
    return false;
  }
}, { message: "Invalid Base64 string" });
var BlobResourceContentsSchema = ResourceContentsSchema.extend({
  /**
   * A base64-encoded string representing the binary data of the item.
   */
  blob: Base64Schema
});
var RoleSchema = _enum(["user", "assistant"]);
var AnnotationsSchema = object2({
  /**
   * Intended audience(s) for the resource.
   */
  audience: array(RoleSchema).optional(),
  /**
   * Importance hint for the resource, from 0 (least) to 1 (most).
   */
  priority: number2().min(0).max(1).optional(),
  /**
   * ISO 8601 timestamp for the most recent modification.
   */
  lastModified: iso_exports2.datetime({ offset: true }).optional()
});
var ResourceSchema = object2({
  ...BaseMetadataSchema.shape,
  ...IconsSchema.shape,
  /**
   * The URI of this resource.
   */
  uri: string2(),
  /**
   * A description of what this resource represents.
   *
   * This can be used by clients to improve the LLM's understanding of available resources. It can be thought of like a "hint" to the model.
   */
  description: optional(string2()),
  /**
   * The MIME type of this resource, if known.
   */
  mimeType: optional(string2()),
  /**
   * The size of the raw resource content, in bytes (i.e., before base64 encoding or any tokenization), if known.
   *
   * This can be used by Hosts to display file sizes and estimate context window usage.
   */
  size: optional(number2()),
  /**
   * Optional annotations for the client.
   */
  annotations: AnnotationsSchema.optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: optional(looseObject({}))
});
var ResourceTemplateSchema = object2({
  ...BaseMetadataSchema.shape,
  ...IconsSchema.shape,
  /**
   * A URI template (according to RFC 6570) that can be used to construct resource URIs.
   */
  uriTemplate: string2(),
  /**
   * A description of what this template is for.
   *
   * This can be used by clients to improve the LLM's understanding of available resources. It can be thought of like a "hint" to the model.
   */
  description: optional(string2()),
  /**
   * The MIME type for all resources that match this template. This should only be included if all resources matching this template have the same type.
   */
  mimeType: optional(string2()),
  /**
   * Optional annotations for the client.
   */
  annotations: AnnotationsSchema.optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: optional(looseObject({}))
});
var ListResourcesRequestSchema = PaginatedRequestSchema.extend({
  method: literal("resources/list")
});
var ListResourcesResultSchema = PaginatedResultSchema.extend({
  resources: array(ResourceSchema)
});
var ListResourceTemplatesRequestSchema = PaginatedRequestSchema.extend({
  method: literal("resources/templates/list")
});
var ListResourceTemplatesResultSchema = PaginatedResultSchema.extend({
  resourceTemplates: array(ResourceTemplateSchema)
});
var ResourceRequestParamsSchema = BaseRequestParamsSchema.extend({
  /**
   * The URI of the resource to read. The URI can use any protocol; it is up to the server how to interpret it.
   *
   * @format uri
   */
  uri: string2()
});
var ReadResourceRequestParamsSchema = ResourceRequestParamsSchema;
var ReadResourceRequestSchema = RequestSchema.extend({
  method: literal("resources/read"),
  params: ReadResourceRequestParamsSchema
});
var ReadResourceResultSchema = ResultSchema.extend({
  contents: array(union([TextResourceContentsSchema, BlobResourceContentsSchema]))
});
var ResourceListChangedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/resources/list_changed"),
  params: NotificationsParamsSchema.optional()
});
var SubscribeRequestParamsSchema = ResourceRequestParamsSchema;
var SubscribeRequestSchema = RequestSchema.extend({
  method: literal("resources/subscribe"),
  params: SubscribeRequestParamsSchema
});
var UnsubscribeRequestParamsSchema = ResourceRequestParamsSchema;
var UnsubscribeRequestSchema = RequestSchema.extend({
  method: literal("resources/unsubscribe"),
  params: UnsubscribeRequestParamsSchema
});
var ResourceUpdatedNotificationParamsSchema = NotificationsParamsSchema.extend({
  /**
   * The URI of the resource that has been updated. This might be a sub-resource of the one that the client actually subscribed to.
   */
  uri: string2()
});
var ResourceUpdatedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/resources/updated"),
  params: ResourceUpdatedNotificationParamsSchema
});
var PromptArgumentSchema = object2({
  /**
   * The name of the argument.
   */
  name: string2(),
  /**
   * A human-readable description of the argument.
   */
  description: optional(string2()),
  /**
   * Whether this argument must be provided.
   */
  required: optional(boolean2())
});
var PromptSchema = object2({
  ...BaseMetadataSchema.shape,
  ...IconsSchema.shape,
  /**
   * An optional description of what this prompt provides
   */
  description: optional(string2()),
  /**
   * A list of arguments to use for templating the prompt.
   */
  arguments: optional(array(PromptArgumentSchema)),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: optional(looseObject({}))
});
var ListPromptsRequestSchema = PaginatedRequestSchema.extend({
  method: literal("prompts/list")
});
var ListPromptsResultSchema = PaginatedResultSchema.extend({
  prompts: array(PromptSchema)
});
var GetPromptRequestParamsSchema = BaseRequestParamsSchema.extend({
  /**
   * The name of the prompt or prompt template.
   */
  name: string2(),
  /**
   * Arguments to use for templating the prompt.
   */
  arguments: record(string2(), string2()).optional()
});
var GetPromptRequestSchema = RequestSchema.extend({
  method: literal("prompts/get"),
  params: GetPromptRequestParamsSchema
});
var TextContentSchema = object2({
  type: literal("text"),
  /**
   * The text content of the message.
   */
  text: string2(),
  /**
   * Optional annotations for the client.
   */
  annotations: AnnotationsSchema.optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var ImageContentSchema = object2({
  type: literal("image"),
  /**
   * The base64-encoded image data.
   */
  data: Base64Schema,
  /**
   * The MIME type of the image. Different providers may support different image types.
   */
  mimeType: string2(),
  /**
   * Optional annotations for the client.
   */
  annotations: AnnotationsSchema.optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var AudioContentSchema = object2({
  type: literal("audio"),
  /**
   * The base64-encoded audio data.
   */
  data: Base64Schema,
  /**
   * The MIME type of the audio. Different providers may support different audio types.
   */
  mimeType: string2(),
  /**
   * Optional annotations for the client.
   */
  annotations: AnnotationsSchema.optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var ToolUseContentSchema = object2({
  type: literal("tool_use"),
  /**
   * The name of the tool to invoke.
   * Must match a tool name from the request's tools array.
   */
  name: string2(),
  /**
   * Unique identifier for this tool call.
   * Used to correlate with ToolResultContent in subsequent messages.
   */
  id: string2(),
  /**
   * Arguments to pass to the tool.
   * Must conform to the tool's inputSchema.
   */
  input: record(string2(), unknown()),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var EmbeddedResourceSchema = object2({
  type: literal("resource"),
  resource: union([TextResourceContentsSchema, BlobResourceContentsSchema]),
  /**
   * Optional annotations for the client.
   */
  annotations: AnnotationsSchema.optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var ResourceLinkSchema = ResourceSchema.extend({
  type: literal("resource_link")
});
var ContentBlockSchema = union([
  TextContentSchema,
  ImageContentSchema,
  AudioContentSchema,
  ResourceLinkSchema,
  EmbeddedResourceSchema
]);
var PromptMessageSchema = object2({
  role: RoleSchema,
  content: ContentBlockSchema
});
var GetPromptResultSchema = ResultSchema.extend({
  /**
   * An optional description for the prompt.
   */
  description: string2().optional(),
  messages: array(PromptMessageSchema)
});
var PromptListChangedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/prompts/list_changed"),
  params: NotificationsParamsSchema.optional()
});
var ToolAnnotationsSchema = object2({
  /**
   * A human-readable title for the tool.
   */
  title: string2().optional(),
  /**
   * If true, the tool does not modify its environment.
   *
   * Default: false
   */
  readOnlyHint: boolean2().optional(),
  /**
   * If true, the tool may perform destructive updates to its environment.
   * If false, the tool performs only additive updates.
   *
   * (This property is meaningful only when `readOnlyHint == false`)
   *
   * Default: true
   */
  destructiveHint: boolean2().optional(),
  /**
   * If true, calling the tool repeatedly with the same arguments
   * will have no additional effect on the its environment.
   *
   * (This property is meaningful only when `readOnlyHint == false`)
   *
   * Default: false
   */
  idempotentHint: boolean2().optional(),
  /**
   * If true, this tool may interact with an "open world" of external
   * entities. If false, the tool's domain of interaction is closed.
   * For example, the world of a web search tool is open, whereas that
   * of a memory tool is not.
   *
   * Default: true
   */
  openWorldHint: boolean2().optional()
});
var ToolExecutionSchema = object2({
  /**
   * Indicates the tool's preference for task-augmented execution.
   * - "required": Clients MUST invoke the tool as a task
   * - "optional": Clients MAY invoke the tool as a task or normal request
   * - "forbidden": Clients MUST NOT attempt to invoke the tool as a task
   *
   * If not present, defaults to "forbidden".
   */
  taskSupport: _enum(["required", "optional", "forbidden"]).optional()
});
var ToolSchema = object2({
  ...BaseMetadataSchema.shape,
  ...IconsSchema.shape,
  /**
   * A human-readable description of the tool.
   */
  description: string2().optional(),
  /**
   * A JSON Schema 2020-12 object defining the expected parameters for the tool.
   * Must have type: 'object' at the root level per MCP spec.
   */
  inputSchema: object2({
    type: literal("object"),
    properties: record(string2(), AssertObjectSchema).optional(),
    required: array(string2()).optional()
  }).catchall(unknown()),
  /**
   * An optional JSON Schema 2020-12 object defining the structure of the tool's output
   * returned in the structuredContent field of a CallToolResult.
   * Must have type: 'object' at the root level per MCP spec.
   */
  outputSchema: object2({
    type: literal("object"),
    properties: record(string2(), AssertObjectSchema).optional(),
    required: array(string2()).optional()
  }).catchall(unknown()).optional(),
  /**
   * Optional additional tool information.
   */
  annotations: ToolAnnotationsSchema.optional(),
  /**
   * Execution-related properties for this tool.
   */
  execution: ToolExecutionSchema.optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var ListToolsRequestSchema = PaginatedRequestSchema.extend({
  method: literal("tools/list")
});
var ListToolsResultSchema = PaginatedResultSchema.extend({
  tools: array(ToolSchema)
});
var CallToolResultSchema = ResultSchema.extend({
  /**
   * A list of content objects that represent the result of the tool call.
   *
   * If the Tool does not define an outputSchema, this field MUST be present in the result.
   * For backwards compatibility, this field is always present, but it may be empty.
   */
  content: array(ContentBlockSchema).default([]),
  /**
   * An object containing structured tool output.
   *
   * If the Tool defines an outputSchema, this field MUST be present in the result, and contain a JSON object that matches the schema.
   */
  structuredContent: record(string2(), unknown()).optional(),
  /**
   * Whether the tool call ended in an error.
   *
   * If not set, this is assumed to be false (the call was successful).
   *
   * Any errors that originate from the tool SHOULD be reported inside the result
   * object, with `isError` set to true, _not_ as an MCP protocol-level error
   * response. Otherwise, the LLM would not be able to see that an error occurred
   * and self-correct.
   *
   * However, any errors in _finding_ the tool, an error indicating that the
   * server does not support tool calls, or any other exceptional conditions,
   * should be reported as an MCP error response.
   */
  isError: boolean2().optional()
});
var CompatibilityCallToolResultSchema = CallToolResultSchema.or(ResultSchema.extend({
  toolResult: unknown()
}));
var CallToolRequestParamsSchema = TaskAugmentedRequestParamsSchema.extend({
  /**
   * The name of the tool to call.
   */
  name: string2(),
  /**
   * Arguments to pass to the tool.
   */
  arguments: record(string2(), unknown()).optional()
});
var CallToolRequestSchema = RequestSchema.extend({
  method: literal("tools/call"),
  params: CallToolRequestParamsSchema
});
var ToolListChangedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/tools/list_changed"),
  params: NotificationsParamsSchema.optional()
});
var ListChangedOptionsBaseSchema = object2({
  /**
   * If true, the list will be refreshed automatically when a list changed notification is received.
   * The callback will be called with the updated list.
   *
   * If false, the callback will be called with null items, allowing manual refresh.
   *
   * @default true
   */
  autoRefresh: boolean2().default(true),
  /**
   * Debounce time in milliseconds for list changed notification processing.
   *
   * Multiple notifications received within this timeframe will only trigger one refresh.
   * Set to 0 to disable debouncing.
   *
   * @default 300
   */
  debounceMs: number2().int().nonnegative().default(300)
});
var LoggingLevelSchema = _enum(["debug", "info", "notice", "warning", "error", "critical", "alert", "emergency"]);
var SetLevelRequestParamsSchema = BaseRequestParamsSchema.extend({
  /**
   * The level of logging that the client wants to receive from the server. The server should send all logs at this level and higher (i.e., more severe) to the client as notifications/logging/message.
   */
  level: LoggingLevelSchema
});
var SetLevelRequestSchema = RequestSchema.extend({
  method: literal("logging/setLevel"),
  params: SetLevelRequestParamsSchema
});
var LoggingMessageNotificationParamsSchema = NotificationsParamsSchema.extend({
  /**
   * The severity of this log message.
   */
  level: LoggingLevelSchema,
  /**
   * An optional name of the logger issuing this message.
   */
  logger: string2().optional(),
  /**
   * The data to be logged, such as a string message or an object. Any JSON serializable type is allowed here.
   */
  data: unknown()
});
var LoggingMessageNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/message"),
  params: LoggingMessageNotificationParamsSchema
});
var ModelHintSchema = object2({
  /**
   * A hint for a model name.
   */
  name: string2().optional()
});
var ModelPreferencesSchema = object2({
  /**
   * Optional hints to use for model selection.
   */
  hints: array(ModelHintSchema).optional(),
  /**
   * How much to prioritize cost when selecting a model.
   */
  costPriority: number2().min(0).max(1).optional(),
  /**
   * How much to prioritize sampling speed (latency) when selecting a model.
   */
  speedPriority: number2().min(0).max(1).optional(),
  /**
   * How much to prioritize intelligence and capabilities when selecting a model.
   */
  intelligencePriority: number2().min(0).max(1).optional()
});
var ToolChoiceSchema = object2({
  /**
   * Controls when tools are used:
   * - "auto": Model decides whether to use tools (default)
   * - "required": Model MUST use at least one tool before completing
   * - "none": Model MUST NOT use any tools
   */
  mode: _enum(["auto", "required", "none"]).optional()
});
var ToolResultContentSchema = object2({
  type: literal("tool_result"),
  toolUseId: string2().describe("The unique identifier for the corresponding tool call."),
  content: array(ContentBlockSchema).default([]),
  structuredContent: object2({}).loose().optional(),
  isError: boolean2().optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var SamplingContentSchema = discriminatedUnion("type", [TextContentSchema, ImageContentSchema, AudioContentSchema]);
var SamplingMessageContentBlockSchema = discriminatedUnion("type", [
  TextContentSchema,
  ImageContentSchema,
  AudioContentSchema,
  ToolUseContentSchema,
  ToolResultContentSchema
]);
var SamplingMessageSchema = object2({
  role: RoleSchema,
  content: union([SamplingMessageContentBlockSchema, array(SamplingMessageContentBlockSchema)]),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var CreateMessageRequestParamsSchema = TaskAugmentedRequestParamsSchema.extend({
  messages: array(SamplingMessageSchema),
  /**
   * The server's preferences for which model to select. The client MAY modify or omit this request.
   */
  modelPreferences: ModelPreferencesSchema.optional(),
  /**
   * An optional system prompt the server wants to use for sampling. The client MAY modify or omit this prompt.
   */
  systemPrompt: string2().optional(),
  /**
   * A request to include context from one or more MCP servers (including the caller), to be attached to the prompt.
   * The client MAY ignore this request.
   *
   * Default is "none". Values "thisServer" and "allServers" are soft-deprecated. Servers SHOULD only use these values if the client
   * declares ClientCapabilities.sampling.context. These values may be removed in future spec releases.
   */
  includeContext: _enum(["none", "thisServer", "allServers"]).optional(),
  temperature: number2().optional(),
  /**
   * The requested maximum number of tokens to sample (to prevent runaway completions).
   *
   * The client MAY choose to sample fewer tokens than the requested maximum.
   */
  maxTokens: number2().int(),
  stopSequences: array(string2()).optional(),
  /**
   * Optional metadata to pass through to the LLM provider. The format of this metadata is provider-specific.
   */
  metadata: AssertObjectSchema.optional(),
  /**
   * Tools that the model may use during generation.
   * The client MUST return an error if this field is provided but ClientCapabilities.sampling.tools is not declared.
   */
  tools: array(ToolSchema).optional(),
  /**
   * Controls how the model uses tools.
   * The client MUST return an error if this field is provided but ClientCapabilities.sampling.tools is not declared.
   * Default is `{ mode: "auto" }`.
   */
  toolChoice: ToolChoiceSchema.optional()
});
var CreateMessageRequestSchema = RequestSchema.extend({
  method: literal("sampling/createMessage"),
  params: CreateMessageRequestParamsSchema
});
var CreateMessageResultSchema = ResultSchema.extend({
  /**
   * The name of the model that generated the message.
   */
  model: string2(),
  /**
   * The reason why sampling stopped, if known.
   *
   * Standard values:
   * - "endTurn": Natural end of the assistant's turn
   * - "stopSequence": A stop sequence was encountered
   * - "maxTokens": Maximum token limit was reached
   *
   * This field is an open string to allow for provider-specific stop reasons.
   */
  stopReason: optional(_enum(["endTurn", "stopSequence", "maxTokens"]).or(string2())),
  role: RoleSchema,
  /**
   * Response content. Single content block (text, image, or audio).
   */
  content: SamplingContentSchema
});
var CreateMessageResultWithToolsSchema = ResultSchema.extend({
  /**
   * The name of the model that generated the message.
   */
  model: string2(),
  /**
   * The reason why sampling stopped, if known.
   *
   * Standard values:
   * - "endTurn": Natural end of the assistant's turn
   * - "stopSequence": A stop sequence was encountered
   * - "maxTokens": Maximum token limit was reached
   * - "toolUse": The model wants to use one or more tools
   *
   * This field is an open string to allow for provider-specific stop reasons.
   */
  stopReason: optional(_enum(["endTurn", "stopSequence", "maxTokens", "toolUse"]).or(string2())),
  role: RoleSchema,
  /**
   * Response content. May be a single block or array. May include ToolUseContent if stopReason is "toolUse".
   */
  content: union([SamplingMessageContentBlockSchema, array(SamplingMessageContentBlockSchema)])
});
var BooleanSchemaSchema = object2({
  type: literal("boolean"),
  title: string2().optional(),
  description: string2().optional(),
  default: boolean2().optional()
});
var StringSchemaSchema = object2({
  type: literal("string"),
  title: string2().optional(),
  description: string2().optional(),
  minLength: number2().optional(),
  maxLength: number2().optional(),
  format: _enum(["email", "uri", "date", "date-time"]).optional(),
  default: string2().optional()
});
var NumberSchemaSchema = object2({
  type: _enum(["number", "integer"]),
  title: string2().optional(),
  description: string2().optional(),
  minimum: number2().optional(),
  maximum: number2().optional(),
  default: number2().optional()
});
var UntitledSingleSelectEnumSchemaSchema = object2({
  type: literal("string"),
  title: string2().optional(),
  description: string2().optional(),
  enum: array(string2()),
  default: string2().optional()
});
var TitledSingleSelectEnumSchemaSchema = object2({
  type: literal("string"),
  title: string2().optional(),
  description: string2().optional(),
  oneOf: array(object2({
    const: string2(),
    title: string2()
  })),
  default: string2().optional()
});
var LegacyTitledEnumSchemaSchema = object2({
  type: literal("string"),
  title: string2().optional(),
  description: string2().optional(),
  enum: array(string2()),
  enumNames: array(string2()).optional(),
  default: string2().optional()
});
var SingleSelectEnumSchemaSchema = union([UntitledSingleSelectEnumSchemaSchema, TitledSingleSelectEnumSchemaSchema]);
var UntitledMultiSelectEnumSchemaSchema = object2({
  type: literal("array"),
  title: string2().optional(),
  description: string2().optional(),
  minItems: number2().optional(),
  maxItems: number2().optional(),
  items: object2({
    type: literal("string"),
    enum: array(string2())
  }),
  default: array(string2()).optional()
});
var TitledMultiSelectEnumSchemaSchema = object2({
  type: literal("array"),
  title: string2().optional(),
  description: string2().optional(),
  minItems: number2().optional(),
  maxItems: number2().optional(),
  items: object2({
    anyOf: array(object2({
      const: string2(),
      title: string2()
    }))
  }),
  default: array(string2()).optional()
});
var MultiSelectEnumSchemaSchema = union([UntitledMultiSelectEnumSchemaSchema, TitledMultiSelectEnumSchemaSchema]);
var EnumSchemaSchema = union([LegacyTitledEnumSchemaSchema, SingleSelectEnumSchemaSchema, MultiSelectEnumSchemaSchema]);
var PrimitiveSchemaDefinitionSchema = union([EnumSchemaSchema, BooleanSchemaSchema, StringSchemaSchema, NumberSchemaSchema]);
var ElicitRequestFormParamsSchema = TaskAugmentedRequestParamsSchema.extend({
  /**
   * The elicitation mode.
   *
   * Optional for backward compatibility. Clients MUST treat missing mode as "form".
   */
  mode: literal("form").optional(),
  /**
   * The message to present to the user describing what information is being requested.
   */
  message: string2(),
  /**
   * A restricted subset of JSON Schema.
   * Only top-level properties are allowed, without nesting.
   */
  requestedSchema: object2({
    type: literal("object"),
    properties: record(string2(), PrimitiveSchemaDefinitionSchema),
    required: array(string2()).optional()
  })
});
var ElicitRequestURLParamsSchema = TaskAugmentedRequestParamsSchema.extend({
  /**
   * The elicitation mode.
   */
  mode: literal("url"),
  /**
   * The message to present to the user explaining why the interaction is needed.
   */
  message: string2(),
  /**
   * The ID of the elicitation, which must be unique within the context of the server.
   * The client MUST treat this ID as an opaque value.
   */
  elicitationId: string2(),
  /**
   * The URL that the user should navigate to.
   */
  url: string2().url()
});
var ElicitRequestParamsSchema = union([ElicitRequestFormParamsSchema, ElicitRequestURLParamsSchema]);
var ElicitRequestSchema = RequestSchema.extend({
  method: literal("elicitation/create"),
  params: ElicitRequestParamsSchema
});
var ElicitationCompleteNotificationParamsSchema = NotificationsParamsSchema.extend({
  /**
   * The ID of the elicitation that completed.
   */
  elicitationId: string2()
});
var ElicitationCompleteNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/elicitation/complete"),
  params: ElicitationCompleteNotificationParamsSchema
});
var ElicitResultSchema = ResultSchema.extend({
  /**
   * The user action in response to the elicitation.
   * - "accept": User submitted the form/confirmed the action
   * - "decline": User explicitly decline the action
   * - "cancel": User dismissed without making an explicit choice
   */
  action: _enum(["accept", "decline", "cancel"]),
  /**
   * The submitted form data, only present when action is "accept".
   * Contains values matching the requested schema.
   * Per MCP spec, content is "typically omitted" for decline/cancel actions.
   * We normalize null to undefined for leniency while maintaining type compatibility.
   */
  content: preprocess((val) => val === null ? void 0 : val, record(string2(), union([string2(), number2(), boolean2(), array(string2())])).optional())
});
var ResourceTemplateReferenceSchema = object2({
  type: literal("ref/resource"),
  /**
   * The URI or URI template of the resource.
   */
  uri: string2()
});
var PromptReferenceSchema = object2({
  type: literal("ref/prompt"),
  /**
   * The name of the prompt or prompt template
   */
  name: string2()
});
var CompleteRequestParamsSchema = BaseRequestParamsSchema.extend({
  ref: union([PromptReferenceSchema, ResourceTemplateReferenceSchema]),
  /**
   * The argument's information
   */
  argument: object2({
    /**
     * The name of the argument
     */
    name: string2(),
    /**
     * The value of the argument to use for completion matching.
     */
    value: string2()
  }),
  context: object2({
    /**
     * Previously-resolved variables in a URI template or prompt.
     */
    arguments: record(string2(), string2()).optional()
  }).optional()
});
var CompleteRequestSchema = RequestSchema.extend({
  method: literal("completion/complete"),
  params: CompleteRequestParamsSchema
});
function assertCompleteRequestPrompt(request) {
  if (request.params.ref.type !== "ref/prompt") {
    throw new TypeError(`Expected CompleteRequestPrompt, but got ${request.params.ref.type}`);
  }
  void request;
}
function assertCompleteRequestResourceTemplate(request) {
  if (request.params.ref.type !== "ref/resource") {
    throw new TypeError(`Expected CompleteRequestResourceTemplate, but got ${request.params.ref.type}`);
  }
  void request;
}
var CompleteResultSchema = ResultSchema.extend({
  completion: looseObject({
    /**
     * An array of completion values. Must not exceed 100 items.
     */
    values: array(string2()).max(100),
    /**
     * The total number of completion options available. This can exceed the number of values actually sent in the response.
     */
    total: optional(number2().int()),
    /**
     * Indicates whether there are additional completion options beyond those provided in the current response, even if the exact total is unknown.
     */
    hasMore: optional(boolean2())
  })
});
var RootSchema = object2({
  /**
   * The URI identifying the root. This *must* start with file:// for now.
   */
  uri: string2().startsWith("file://"),
  /**
   * An optional name for the root.
   */
  name: string2().optional(),
  /**
   * See [MCP specification](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/47339c03c143bb4ec01a26e721a1b8fe66634ebe/docs/specification/draft/basic/index.mdx#general-fields)
   * for notes on _meta usage.
   */
  _meta: record(string2(), unknown()).optional()
});
var ListRootsRequestSchema = RequestSchema.extend({
  method: literal("roots/list"),
  params: BaseRequestParamsSchema.optional()
});
var ListRootsResultSchema = ResultSchema.extend({
  roots: array(RootSchema)
});
var RootsListChangedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/roots/list_changed"),
  params: NotificationsParamsSchema.optional()
});
var ClientRequestSchema = union([
  PingRequestSchema,
  InitializeRequestSchema,
  CompleteRequestSchema,
  SetLevelRequestSchema,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema,
  ReadResourceRequestSchema,
  SubscribeRequestSchema,
  UnsubscribeRequestSchema,
  CallToolRequestSchema,
  ListToolsRequestSchema,
  GetTaskRequestSchema,
  GetTaskPayloadRequestSchema,
  ListTasksRequestSchema,
  CancelTaskRequestSchema
]);
var ClientNotificationSchema = union([
  CancelledNotificationSchema,
  ProgressNotificationSchema,
  InitializedNotificationSchema,
  RootsListChangedNotificationSchema,
  TaskStatusNotificationSchema
]);
var ClientResultSchema = union([
  EmptyResultSchema,
  CreateMessageResultSchema,
  CreateMessageResultWithToolsSchema,
  ElicitResultSchema,
  ListRootsResultSchema,
  GetTaskResultSchema,
  ListTasksResultSchema,
  CreateTaskResultSchema
]);
var ServerRequestSchema = union([
  PingRequestSchema,
  CreateMessageRequestSchema,
  ElicitRequestSchema,
  ListRootsRequestSchema,
  GetTaskRequestSchema,
  GetTaskPayloadRequestSchema,
  ListTasksRequestSchema,
  CancelTaskRequestSchema
]);
var ServerNotificationSchema = union([
  CancelledNotificationSchema,
  ProgressNotificationSchema,
  LoggingMessageNotificationSchema,
  ResourceUpdatedNotificationSchema,
  ResourceListChangedNotificationSchema,
  ToolListChangedNotificationSchema,
  PromptListChangedNotificationSchema,
  TaskStatusNotificationSchema,
  ElicitationCompleteNotificationSchema
]);
var ServerResultSchema = union([
  EmptyResultSchema,
  InitializeResultSchema,
  CompleteResultSchema,
  GetPromptResultSchema,
  ListPromptsResultSchema,
  ListResourcesResultSchema,
  ListResourceTemplatesResultSchema,
  ReadResourceResultSchema,
  CallToolResultSchema,
  ListToolsResultSchema,
  GetTaskResultSchema,
  ListTasksResultSchema,
  CreateTaskResultSchema
]);
var McpError = class _McpError extends Error {
  constructor(code, message, data) {
    super(`MCP error ${code}: ${message}`);
    this.code = code;
    this.data = data;
    this.name = "McpError";
  }
  /**
   * Factory method to create the appropriate error type based on the error code and data
   */
  static fromError(code, message, data) {
    if (code === ErrorCode.UrlElicitationRequired && data) {
      const errorData = data;
      if (errorData.elicitations) {
        return new UrlElicitationRequiredError(errorData.elicitations, message);
      }
    }
    return new _McpError(code, message, data);
  }
};
var UrlElicitationRequiredError = class extends McpError {
  constructor(elicitations, message = `URL elicitation${elicitations.length > 1 ? "s" : ""} required`) {
    super(ErrorCode.UrlElicitationRequired, message, {
      elicitations
    });
  }
  get elicitations() {
    return this.data?.elicitations ?? [];
  }
};

// node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@3.25.76/node_modules/@modelcontextprotocol/sdk/dist/esm/experimental/tasks/interfaces.js
function isTerminal(status) {
  return status === "completed" || status === "failed" || status === "cancelled";
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/Options.js
var ignoreOverride = /* @__PURE__ */ Symbol("Let zodToJsonSchema decide on which parser to use");
var defaultOptions = {
  name: void 0,
  $refStrategy: "root",
  basePath: ["#"],
  effectStrategy: "input",
  pipeStrategy: "all",
  dateStrategy: "format:date-time",
  mapStrategy: "entries",
  removeAdditionalStrategy: "passthrough",
  allowedAdditionalProperties: true,
  rejectedAdditionalProperties: false,
  definitionPath: "definitions",
  target: "jsonSchema7",
  strictUnions: false,
  definitions: {},
  errorMessages: false,
  markdownDescription: false,
  patternStrategy: "escape",
  applyRegexFlags: false,
  emailStrategy: "format:email",
  base64Strategy: "contentEncoding:base64",
  nameStrategy: "ref",
  openAiAnyTypeName: "OpenAiAnyType"
};
var getDefaultOptions = (options) => typeof options === "string" ? {
  ...defaultOptions,
  name: options
} : {
  ...defaultOptions,
  ...options
};

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/Refs.js
var getRefs = (options) => {
  const _options = getDefaultOptions(options);
  const currentPath = _options.name !== void 0 ? [..._options.basePath, _options.definitionPath, _options.name] : _options.basePath;
  return {
    ..._options,
    flags: { hasReferencedOpenAiAnyType: false },
    currentPath,
    propertyPath: void 0,
    seen: new Map(Object.entries(_options.definitions).map(([name, def]) => [
      def._def,
      {
        def: def._def,
        path: [..._options.basePath, _options.definitionPath, name],
        // Resolution of references will be forced even though seen, so it's ok that the schema is undefined here for now.
        jsonSchema: void 0
      }
    ]))
  };
};

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/errorMessages.js
function addErrorMessage(res, key, errorMessage, refs) {
  if (!refs?.errorMessages)
    return;
  if (errorMessage) {
    res.errorMessage = {
      ...res.errorMessage,
      [key]: errorMessage
    };
  }
}
function setResponseValueAndErrors(res, key, value, errorMessage, refs) {
  res[key] = value;
  addErrorMessage(res, key, errorMessage, refs);
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/getRelativePath.js
var getRelativePath = (pathA, pathB) => {
  let i = 0;
  for (; i < pathA.length && i < pathB.length; i++) {
    if (pathA[i] !== pathB[i])
      break;
  }
  return [(pathA.length - i).toString(), ...pathB.slice(i)].join("/");
};

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/any.js
function parseAnyDef(refs) {
  if (refs.target !== "openAi") {
    return {};
  }
  const anyDefinitionPath = [
    ...refs.basePath,
    refs.definitionPath,
    refs.openAiAnyTypeName
  ];
  refs.flags.hasReferencedOpenAiAnyType = true;
  return {
    $ref: refs.$refStrategy === "relative" ? getRelativePath(anyDefinitionPath, refs.currentPath) : anyDefinitionPath.join("/")
  };
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/array.js
function parseArrayDef(def, refs) {
  const res = {
    type: "array"
  };
  if (def.type?._def && def.type?._def?.typeName !== ZodFirstPartyTypeKind.ZodAny) {
    res.items = parseDef(def.type._def, {
      ...refs,
      currentPath: [...refs.currentPath, "items"]
    });
  }
  if (def.minLength) {
    setResponseValueAndErrors(res, "minItems", def.minLength.value, def.minLength.message, refs);
  }
  if (def.maxLength) {
    setResponseValueAndErrors(res, "maxItems", def.maxLength.value, def.maxLength.message, refs);
  }
  if (def.exactLength) {
    setResponseValueAndErrors(res, "minItems", def.exactLength.value, def.exactLength.message, refs);
    setResponseValueAndErrors(res, "maxItems", def.exactLength.value, def.exactLength.message, refs);
  }
  return res;
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/bigint.js
function parseBigintDef(def, refs) {
  const res = {
    type: "integer",
    format: "int64"
  };
  if (!def.checks)
    return res;
  for (const check2 of def.checks) {
    switch (check2.kind) {
      case "min":
        if (refs.target === "jsonSchema7") {
          if (check2.inclusive) {
            setResponseValueAndErrors(res, "minimum", check2.value, check2.message, refs);
          } else {
            setResponseValueAndErrors(res, "exclusiveMinimum", check2.value, check2.message, refs);
          }
        } else {
          if (!check2.inclusive) {
            res.exclusiveMinimum = true;
          }
          setResponseValueAndErrors(res, "minimum", check2.value, check2.message, refs);
        }
        break;
      case "max":
        if (refs.target === "jsonSchema7") {
          if (check2.inclusive) {
            setResponseValueAndErrors(res, "maximum", check2.value, check2.message, refs);
          } else {
            setResponseValueAndErrors(res, "exclusiveMaximum", check2.value, check2.message, refs);
          }
        } else {
          if (!check2.inclusive) {
            res.exclusiveMaximum = true;
          }
          setResponseValueAndErrors(res, "maximum", check2.value, check2.message, refs);
        }
        break;
      case "multipleOf":
        setResponseValueAndErrors(res, "multipleOf", check2.value, check2.message, refs);
        break;
    }
  }
  return res;
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/boolean.js
function parseBooleanDef() {
  return {
    type: "boolean"
  };
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/branded.js
function parseBrandedDef(_def, refs) {
  return parseDef(_def.type._def, refs);
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/catch.js
var parseCatchDef = (def, refs) => {
  return parseDef(def.innerType._def, refs);
};

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/date.js
function parseDateDef(def, refs, overrideDateStrategy) {
  const strategy = overrideDateStrategy ?? refs.dateStrategy;
  if (Array.isArray(strategy)) {
    return {
      anyOf: strategy.map((item, i) => parseDateDef(def, refs, item))
    };
  }
  switch (strategy) {
    case "string":
    case "format:date-time":
      return {
        type: "string",
        format: "date-time"
      };
    case "format:date":
      return {
        type: "string",
        format: "date"
      };
    case "integer":
      return integerDateParser(def, refs);
  }
}
var integerDateParser = (def, refs) => {
  const res = {
    type: "integer",
    format: "unix-time"
  };
  if (refs.target === "openApi3") {
    return res;
  }
  for (const check2 of def.checks) {
    switch (check2.kind) {
      case "min":
        setResponseValueAndErrors(
          res,
          "minimum",
          check2.value,
          // This is in milliseconds
          check2.message,
          refs
        );
        break;
      case "max":
        setResponseValueAndErrors(
          res,
          "maximum",
          check2.value,
          // This is in milliseconds
          check2.message,
          refs
        );
        break;
    }
  }
  return res;
};

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/default.js
function parseDefaultDef(_def, refs) {
  return {
    ...parseDef(_def.innerType._def, refs),
    default: _def.defaultValue()
  };
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/effects.js
function parseEffectsDef(_def, refs) {
  return refs.effectStrategy === "input" ? parseDef(_def.schema._def, refs) : parseAnyDef(refs);
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/enum.js
function parseEnumDef(def) {
  return {
    type: "string",
    enum: Array.from(def.values)
  };
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/intersection.js
var isJsonSchema7AllOfType = (type) => {
  if ("type" in type && type.type === "string")
    return false;
  return "allOf" in type;
};
function parseIntersectionDef(def, refs) {
  const allOf = [
    parseDef(def.left._def, {
      ...refs,
      currentPath: [...refs.currentPath, "allOf", "0"]
    }),
    parseDef(def.right._def, {
      ...refs,
      currentPath: [...refs.currentPath, "allOf", "1"]
    })
  ].filter((x) => !!x);
  let unevaluatedProperties = refs.target === "jsonSchema2019-09" ? { unevaluatedProperties: false } : void 0;
  const mergedAllOf = [];
  allOf.forEach((schema) => {
    if (isJsonSchema7AllOfType(schema)) {
      mergedAllOf.push(...schema.allOf);
      if (schema.unevaluatedProperties === void 0) {
        unevaluatedProperties = void 0;
      }
    } else {
      let nestedSchema = schema;
      if ("additionalProperties" in schema && schema.additionalProperties === false) {
        const { additionalProperties, ...rest } = schema;
        nestedSchema = rest;
      } else {
        unevaluatedProperties = void 0;
      }
      mergedAllOf.push(nestedSchema);
    }
  });
  return mergedAllOf.length ? {
    allOf: mergedAllOf,
    ...unevaluatedProperties
  } : void 0;
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/literal.js
function parseLiteralDef(def, refs) {
  const parsedType2 = typeof def.value;
  if (parsedType2 !== "bigint" && parsedType2 !== "number" && parsedType2 !== "boolean" && parsedType2 !== "string") {
    return {
      type: Array.isArray(def.value) ? "array" : "object"
    };
  }
  if (refs.target === "openApi3") {
    return {
      type: parsedType2 === "bigint" ? "integer" : parsedType2,
      enum: [def.value]
    };
  }
  return {
    type: parsedType2 === "bigint" ? "integer" : parsedType2,
    const: def.value
  };
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/string.js
var emojiRegex2 = void 0;
var zodPatterns = {
  /**
   * `c` was changed to `[cC]` to replicate /i flag
   */
  cuid: /^[cC][^\s-]{8,}$/,
  cuid2: /^[0-9a-z]+$/,
  ulid: /^[0-9A-HJKMNP-TV-Z]{26}$/,
  /**
   * `a-z` was added to replicate /i flag
   */
  email: /^(?!\.)(?!.*\.\.)([a-zA-Z0-9_'+\-\.]*)[a-zA-Z0-9_+-]@([a-zA-Z0-9][a-zA-Z0-9\-]*\.)+[a-zA-Z]{2,}$/,
  /**
   * Constructed a valid Unicode RegExp
   *
   * Lazily instantiate since this type of regex isn't supported
   * in all envs (e.g. React Native).
   *
   * See:
   * https://github.com/colinhacks/zod/issues/2433
   * Fix in Zod:
   * https://github.com/colinhacks/zod/commit/9340fd51e48576a75adc919bff65dbc4a5d4c99b
   */
  emoji: () => {
    if (emojiRegex2 === void 0) {
      emojiRegex2 = RegExp("^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$", "u");
    }
    return emojiRegex2;
  },
  /**
   * Unused
   */
  uuid: /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/,
  /**
   * Unused
   */
  ipv4: /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/,
  ipv4Cidr: /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/(3[0-2]|[12]?[0-9])$/,
  /**
   * Unused
   */
  ipv6: /^(([a-f0-9]{1,4}:){7}|::([a-f0-9]{1,4}:){0,6}|([a-f0-9]{1,4}:){1}:([a-f0-9]{1,4}:){0,5}|([a-f0-9]{1,4}:){2}:([a-f0-9]{1,4}:){0,4}|([a-f0-9]{1,4}:){3}:([a-f0-9]{1,4}:){0,3}|([a-f0-9]{1,4}:){4}:([a-f0-9]{1,4}:){0,2}|([a-f0-9]{1,4}:){5}:([a-f0-9]{1,4}:){0,1})([a-f0-9]{1,4}|(((25[0-5])|(2[0-4][0-9])|(1[0-9]{2})|([0-9]{1,2}))\.){3}((25[0-5])|(2[0-4][0-9])|(1[0-9]{2})|([0-9]{1,2})))$/,
  ipv6Cidr: /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/,
  base64: /^([0-9a-zA-Z+/]{4})*(([0-9a-zA-Z+/]{2}==)|([0-9a-zA-Z+/]{3}=))?$/,
  base64url: /^([0-9a-zA-Z-_]{4})*(([0-9a-zA-Z-_]{2}(==)?)|([0-9a-zA-Z-_]{3}(=)?))?$/,
  nanoid: /^[a-zA-Z0-9_-]{21}$/,
  jwt: /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]*$/
};
function parseStringDef(def, refs) {
  const res = {
    type: "string"
  };
  if (def.checks) {
    for (const check2 of def.checks) {
      switch (check2.kind) {
        case "min":
          setResponseValueAndErrors(res, "minLength", typeof res.minLength === "number" ? Math.max(res.minLength, check2.value) : check2.value, check2.message, refs);
          break;
        case "max":
          setResponseValueAndErrors(res, "maxLength", typeof res.maxLength === "number" ? Math.min(res.maxLength, check2.value) : check2.value, check2.message, refs);
          break;
        case "email":
          switch (refs.emailStrategy) {
            case "format:email":
              addFormat(res, "email", check2.message, refs);
              break;
            case "format:idn-email":
              addFormat(res, "idn-email", check2.message, refs);
              break;
            case "pattern:zod":
              addPattern(res, zodPatterns.email, check2.message, refs);
              break;
          }
          break;
        case "url":
          addFormat(res, "uri", check2.message, refs);
          break;
        case "uuid":
          addFormat(res, "uuid", check2.message, refs);
          break;
        case "regex":
          addPattern(res, check2.regex, check2.message, refs);
          break;
        case "cuid":
          addPattern(res, zodPatterns.cuid, check2.message, refs);
          break;
        case "cuid2":
          addPattern(res, zodPatterns.cuid2, check2.message, refs);
          break;
        case "startsWith":
          addPattern(res, RegExp(`^${escapeLiteralCheckValue(check2.value, refs)}`), check2.message, refs);
          break;
        case "endsWith":
          addPattern(res, RegExp(`${escapeLiteralCheckValue(check2.value, refs)}$`), check2.message, refs);
          break;
        case "datetime":
          addFormat(res, "date-time", check2.message, refs);
          break;
        case "date":
          addFormat(res, "date", check2.message, refs);
          break;
        case "time":
          addFormat(res, "time", check2.message, refs);
          break;
        case "duration":
          addFormat(res, "duration", check2.message, refs);
          break;
        case "length":
          setResponseValueAndErrors(res, "minLength", typeof res.minLength === "number" ? Math.max(res.minLength, check2.value) : check2.value, check2.message, refs);
          setResponseValueAndErrors(res, "maxLength", typeof res.maxLength === "number" ? Math.min(res.maxLength, check2.value) : check2.value, check2.message, refs);
          break;
        case "includes": {
          addPattern(res, RegExp(escapeLiteralCheckValue(check2.value, refs)), check2.message, refs);
          break;
        }
        case "ip": {
          if (check2.version !== "v6") {
            addFormat(res, "ipv4", check2.message, refs);
          }
          if (check2.version !== "v4") {
            addFormat(res, "ipv6", check2.message, refs);
          }
          break;
        }
        case "base64url":
          addPattern(res, zodPatterns.base64url, check2.message, refs);
          break;
        case "jwt":
          addPattern(res, zodPatterns.jwt, check2.message, refs);
          break;
        case "cidr": {
          if (check2.version !== "v6") {
            addPattern(res, zodPatterns.ipv4Cidr, check2.message, refs);
          }
          if (check2.version !== "v4") {
            addPattern(res, zodPatterns.ipv6Cidr, check2.message, refs);
          }
          break;
        }
        case "emoji":
          addPattern(res, zodPatterns.emoji(), check2.message, refs);
          break;
        case "ulid": {
          addPattern(res, zodPatterns.ulid, check2.message, refs);
          break;
        }
        case "base64": {
          switch (refs.base64Strategy) {
            case "format:binary": {
              addFormat(res, "binary", check2.message, refs);
              break;
            }
            case "contentEncoding:base64": {
              setResponseValueAndErrors(res, "contentEncoding", "base64", check2.message, refs);
              break;
            }
            case "pattern:zod": {
              addPattern(res, zodPatterns.base64, check2.message, refs);
              break;
            }
          }
          break;
        }
        case "nanoid": {
          addPattern(res, zodPatterns.nanoid, check2.message, refs);
        }
        case "toLowerCase":
        case "toUpperCase":
        case "trim":
          break;
        default:
          /* @__PURE__ */ ((_) => {
          })(check2);
      }
    }
  }
  return res;
}
function escapeLiteralCheckValue(literal2, refs) {
  return refs.patternStrategy === "escape" ? escapeNonAlphaNumeric(literal2) : literal2;
}
var ALPHA_NUMERIC = new Set("ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvxyz0123456789");
function escapeNonAlphaNumeric(source) {
  let result = "";
  for (let i = 0; i < source.length; i++) {
    if (!ALPHA_NUMERIC.has(source[i])) {
      result += "\\";
    }
    result += source[i];
  }
  return result;
}
function addFormat(schema, value, message, refs) {
  if (schema.format || schema.anyOf?.some((x) => x.format)) {
    if (!schema.anyOf) {
      schema.anyOf = [];
    }
    if (schema.format) {
      schema.anyOf.push({
        format: schema.format,
        ...schema.errorMessage && refs.errorMessages && {
          errorMessage: { format: schema.errorMessage.format }
        }
      });
      delete schema.format;
      if (schema.errorMessage) {
        delete schema.errorMessage.format;
        if (Object.keys(schema.errorMessage).length === 0) {
          delete schema.errorMessage;
        }
      }
    }
    schema.anyOf.push({
      format: value,
      ...message && refs.errorMessages && { errorMessage: { format: message } }
    });
  } else {
    setResponseValueAndErrors(schema, "format", value, message, refs);
  }
}
function addPattern(schema, regex, message, refs) {
  if (schema.pattern || schema.allOf?.some((x) => x.pattern)) {
    if (!schema.allOf) {
      schema.allOf = [];
    }
    if (schema.pattern) {
      schema.allOf.push({
        pattern: schema.pattern,
        ...schema.errorMessage && refs.errorMessages && {
          errorMessage: { pattern: schema.errorMessage.pattern }
        }
      });
      delete schema.pattern;
      if (schema.errorMessage) {
        delete schema.errorMessage.pattern;
        if (Object.keys(schema.errorMessage).length === 0) {
          delete schema.errorMessage;
        }
      }
    }
    schema.allOf.push({
      pattern: stringifyRegExpWithFlags(regex, refs),
      ...message && refs.errorMessages && { errorMessage: { pattern: message } }
    });
  } else {
    setResponseValueAndErrors(schema, "pattern", stringifyRegExpWithFlags(regex, refs), message, refs);
  }
}
function stringifyRegExpWithFlags(regex, refs) {
  if (!refs.applyRegexFlags || !regex.flags) {
    return regex.source;
  }
  const flags = {
    i: regex.flags.includes("i"),
    m: regex.flags.includes("m"),
    s: regex.flags.includes("s")
    // `.` matches newlines
  };
  const source = flags.i ? regex.source.toLowerCase() : regex.source;
  let pattern = "";
  let isEscaped = false;
  let inCharGroup = false;
  let inCharRange = false;
  for (let i = 0; i < source.length; i++) {
    if (isEscaped) {
      pattern += source[i];
      isEscaped = false;
      continue;
    }
    if (flags.i) {
      if (inCharGroup) {
        if (source[i].match(/[a-z]/)) {
          if (inCharRange) {
            pattern += source[i];
            pattern += `${source[i - 2]}-${source[i]}`.toUpperCase();
            inCharRange = false;
          } else if (source[i + 1] === "-" && source[i + 2]?.match(/[a-z]/)) {
            pattern += source[i];
            inCharRange = true;
          } else {
            pattern += `${source[i]}${source[i].toUpperCase()}`;
          }
          continue;
        }
      } else if (source[i].match(/[a-z]/)) {
        pattern += `[${source[i]}${source[i].toUpperCase()}]`;
        continue;
      }
    }
    if (flags.m) {
      if (source[i] === "^") {
        pattern += `(^|(?<=[\r
]))`;
        continue;
      } else if (source[i] === "$") {
        pattern += `($|(?=[\r
]))`;
        continue;
      }
    }
    if (flags.s && source[i] === ".") {
      pattern += inCharGroup ? `${source[i]}\r
` : `[${source[i]}\r
]`;
      continue;
    }
    pattern += source[i];
    if (source[i] === "\\") {
      isEscaped = true;
    } else if (inCharGroup && source[i] === "]") {
      inCharGroup = false;
    } else if (!inCharGroup && source[i] === "[") {
      inCharGroup = true;
    }
  }
  try {
    new RegExp(pattern);
  } catch {
    console.warn(`Could not convert regex pattern at ${refs.currentPath.join("/")} to a flag-independent form! Falling back to the flag-ignorant source`);
    return regex.source;
  }
  return pattern;
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/record.js
function parseRecordDef(def, refs) {
  if (refs.target === "openAi") {
    console.warn("Warning: OpenAI may not support records in schemas! Try an array of key-value pairs instead.");
  }
  if (refs.target === "openApi3" && def.keyType?._def.typeName === ZodFirstPartyTypeKind.ZodEnum) {
    return {
      type: "object",
      required: def.keyType._def.values,
      properties: def.keyType._def.values.reduce((acc, key) => ({
        ...acc,
        [key]: parseDef(def.valueType._def, {
          ...refs,
          currentPath: [...refs.currentPath, "properties", key]
        }) ?? parseAnyDef(refs)
      }), {}),
      additionalProperties: refs.rejectedAdditionalProperties
    };
  }
  const schema = {
    type: "object",
    additionalProperties: parseDef(def.valueType._def, {
      ...refs,
      currentPath: [...refs.currentPath, "additionalProperties"]
    }) ?? refs.allowedAdditionalProperties
  };
  if (refs.target === "openApi3") {
    return schema;
  }
  if (def.keyType?._def.typeName === ZodFirstPartyTypeKind.ZodString && def.keyType._def.checks?.length) {
    const { type, ...keyType } = parseStringDef(def.keyType._def, refs);
    return {
      ...schema,
      propertyNames: keyType
    };
  } else if (def.keyType?._def.typeName === ZodFirstPartyTypeKind.ZodEnum) {
    return {
      ...schema,
      propertyNames: {
        enum: def.keyType._def.values
      }
    };
  } else if (def.keyType?._def.typeName === ZodFirstPartyTypeKind.ZodBranded && def.keyType._def.type._def.typeName === ZodFirstPartyTypeKind.ZodString && def.keyType._def.type._def.checks?.length) {
    const { type, ...keyType } = parseBrandedDef(def.keyType._def, refs);
    return {
      ...schema,
      propertyNames: keyType
    };
  }
  return schema;
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/map.js
function parseMapDef(def, refs) {
  if (refs.mapStrategy === "record") {
    return parseRecordDef(def, refs);
  }
  const keys = parseDef(def.keyType._def, {
    ...refs,
    currentPath: [...refs.currentPath, "items", "items", "0"]
  }) || parseAnyDef(refs);
  const values = parseDef(def.valueType._def, {
    ...refs,
    currentPath: [...refs.currentPath, "items", "items", "1"]
  }) || parseAnyDef(refs);
  return {
    type: "array",
    maxItems: 125,
    items: {
      type: "array",
      items: [keys, values],
      minItems: 2,
      maxItems: 2
    }
  };
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/nativeEnum.js
function parseNativeEnumDef(def) {
  const object3 = def.values;
  const actualKeys = Object.keys(def.values).filter((key) => {
    return typeof object3[object3[key]] !== "number";
  });
  const actualValues = actualKeys.map((key) => object3[key]);
  const parsedTypes = Array.from(new Set(actualValues.map((values) => typeof values)));
  return {
    type: parsedTypes.length === 1 ? parsedTypes[0] === "string" ? "string" : "number" : ["string", "number"],
    enum: actualValues
  };
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/never.js
function parseNeverDef(refs) {
  return refs.target === "openAi" ? void 0 : {
    not: parseAnyDef({
      ...refs,
      currentPath: [...refs.currentPath, "not"]
    })
  };
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/null.js
function parseNullDef(refs) {
  return refs.target === "openApi3" ? {
    enum: ["null"],
    nullable: true
  } : {
    type: "null"
  };
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/union.js
var primitiveMappings = {
  ZodString: "string",
  ZodNumber: "number",
  ZodBigInt: "integer",
  ZodBoolean: "boolean",
  ZodNull: "null"
};
function parseUnionDef(def, refs) {
  if (refs.target === "openApi3")
    return asAnyOf(def, refs);
  const options = def.options instanceof Map ? Array.from(def.options.values()) : def.options;
  if (options.every((x) => x._def.typeName in primitiveMappings && (!x._def.checks || !x._def.checks.length))) {
    const types = options.reduce((types2, x) => {
      const type = primitiveMappings[x._def.typeName];
      return type && !types2.includes(type) ? [...types2, type] : types2;
    }, []);
    return {
      type: types.length > 1 ? types : types[0]
    };
  } else if (options.every((x) => x._def.typeName === "ZodLiteral" && !x.description)) {
    const types = options.reduce((acc, x) => {
      const type = typeof x._def.value;
      switch (type) {
        case "string":
        case "number":
        case "boolean":
          return [...acc, type];
        case "bigint":
          return [...acc, "integer"];
        case "object":
          if (x._def.value === null)
            return [...acc, "null"];
        case "symbol":
        case "undefined":
        case "function":
        default:
          return acc;
      }
    }, []);
    if (types.length === options.length) {
      const uniqueTypes = types.filter((x, i, a) => a.indexOf(x) === i);
      return {
        type: uniqueTypes.length > 1 ? uniqueTypes : uniqueTypes[0],
        enum: options.reduce((acc, x) => {
          return acc.includes(x._def.value) ? acc : [...acc, x._def.value];
        }, [])
      };
    }
  } else if (options.every((x) => x._def.typeName === "ZodEnum")) {
    return {
      type: "string",
      enum: options.reduce((acc, x) => [
        ...acc,
        ...x._def.values.filter((x2) => !acc.includes(x2))
      ], [])
    };
  }
  return asAnyOf(def, refs);
}
var asAnyOf = (def, refs) => {
  const anyOf = (def.options instanceof Map ? Array.from(def.options.values()) : def.options).map((x, i) => parseDef(x._def, {
    ...refs,
    currentPath: [...refs.currentPath, "anyOf", `${i}`]
  })).filter((x) => !!x && (!refs.strictUnions || typeof x === "object" && Object.keys(x).length > 0));
  return anyOf.length ? { anyOf } : void 0;
};

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/nullable.js
function parseNullableDef(def, refs) {
  if (["ZodString", "ZodNumber", "ZodBigInt", "ZodBoolean", "ZodNull"].includes(def.innerType._def.typeName) && (!def.innerType._def.checks || !def.innerType._def.checks.length)) {
    if (refs.target === "openApi3") {
      return {
        type: primitiveMappings[def.innerType._def.typeName],
        nullable: true
      };
    }
    return {
      type: [
        primitiveMappings[def.innerType._def.typeName],
        "null"
      ]
    };
  }
  if (refs.target === "openApi3") {
    const base2 = parseDef(def.innerType._def, {
      ...refs,
      currentPath: [...refs.currentPath]
    });
    if (base2 && "$ref" in base2)
      return { allOf: [base2], nullable: true };
    return base2 && { ...base2, nullable: true };
  }
  const base = parseDef(def.innerType._def, {
    ...refs,
    currentPath: [...refs.currentPath, "anyOf", "0"]
  });
  return base && { anyOf: [base, { type: "null" }] };
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/number.js
function parseNumberDef(def, refs) {
  const res = {
    type: "number"
  };
  if (!def.checks)
    return res;
  for (const check2 of def.checks) {
    switch (check2.kind) {
      case "int":
        res.type = "integer";
        addErrorMessage(res, "type", check2.message, refs);
        break;
      case "min":
        if (refs.target === "jsonSchema7") {
          if (check2.inclusive) {
            setResponseValueAndErrors(res, "minimum", check2.value, check2.message, refs);
          } else {
            setResponseValueAndErrors(res, "exclusiveMinimum", check2.value, check2.message, refs);
          }
        } else {
          if (!check2.inclusive) {
            res.exclusiveMinimum = true;
          }
          setResponseValueAndErrors(res, "minimum", check2.value, check2.message, refs);
        }
        break;
      case "max":
        if (refs.target === "jsonSchema7") {
          if (check2.inclusive) {
            setResponseValueAndErrors(res, "maximum", check2.value, check2.message, refs);
          } else {
            setResponseValueAndErrors(res, "exclusiveMaximum", check2.value, check2.message, refs);
          }
        } else {
          if (!check2.inclusive) {
            res.exclusiveMaximum = true;
          }
          setResponseValueAndErrors(res, "maximum", check2.value, check2.message, refs);
        }
        break;
      case "multipleOf":
        setResponseValueAndErrors(res, "multipleOf", check2.value, check2.message, refs);
        break;
    }
  }
  return res;
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/object.js
function parseObjectDef(def, refs) {
  const forceOptionalIntoNullable = refs.target === "openAi";
  const result = {
    type: "object",
    properties: {}
  };
  const required2 = [];
  const shape = def.shape();
  for (const propName in shape) {
    let propDef = shape[propName];
    if (propDef === void 0 || propDef._def === void 0) {
      continue;
    }
    let propOptional = safeIsOptional(propDef);
    if (propOptional && forceOptionalIntoNullable) {
      if (propDef._def.typeName === "ZodOptional") {
        propDef = propDef._def.innerType;
      }
      if (!propDef.isNullable()) {
        propDef = propDef.nullable();
      }
      propOptional = false;
    }
    const parsedDef = parseDef(propDef._def, {
      ...refs,
      currentPath: [...refs.currentPath, "properties", propName],
      propertyPath: [...refs.currentPath, "properties", propName]
    });
    if (parsedDef === void 0) {
      continue;
    }
    result.properties[propName] = parsedDef;
    if (!propOptional) {
      required2.push(propName);
    }
  }
  if (required2.length) {
    result.required = required2;
  }
  const additionalProperties = decideAdditionalProperties(def, refs);
  if (additionalProperties !== void 0) {
    result.additionalProperties = additionalProperties;
  }
  return result;
}
function decideAdditionalProperties(def, refs) {
  if (def.catchall._def.typeName !== "ZodNever") {
    return parseDef(def.catchall._def, {
      ...refs,
      currentPath: [...refs.currentPath, "additionalProperties"]
    });
  }
  switch (def.unknownKeys) {
    case "passthrough":
      return refs.allowedAdditionalProperties;
    case "strict":
      return refs.rejectedAdditionalProperties;
    case "strip":
      return refs.removeAdditionalStrategy === "strict" ? refs.allowedAdditionalProperties : refs.rejectedAdditionalProperties;
  }
}
function safeIsOptional(schema) {
  try {
    return schema.isOptional();
  } catch {
    return true;
  }
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/optional.js
var parseOptionalDef = (def, refs) => {
  if (refs.currentPath.toString() === refs.propertyPath?.toString()) {
    return parseDef(def.innerType._def, refs);
  }
  const innerSchema = parseDef(def.innerType._def, {
    ...refs,
    currentPath: [...refs.currentPath, "anyOf", "1"]
  });
  return innerSchema ? {
    anyOf: [
      {
        not: parseAnyDef(refs)
      },
      innerSchema
    ]
  } : parseAnyDef(refs);
};

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/pipeline.js
var parsePipelineDef = (def, refs) => {
  if (refs.pipeStrategy === "input") {
    return parseDef(def.in._def, refs);
  } else if (refs.pipeStrategy === "output") {
    return parseDef(def.out._def, refs);
  }
  const a = parseDef(def.in._def, {
    ...refs,
    currentPath: [...refs.currentPath, "allOf", "0"]
  });
  const b = parseDef(def.out._def, {
    ...refs,
    currentPath: [...refs.currentPath, "allOf", a ? "1" : "0"]
  });
  return {
    allOf: [a, b].filter((x) => x !== void 0)
  };
};

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/promise.js
function parsePromiseDef(def, refs) {
  return parseDef(def.type._def, refs);
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/set.js
function parseSetDef(def, refs) {
  const items = parseDef(def.valueType._def, {
    ...refs,
    currentPath: [...refs.currentPath, "items"]
  });
  const schema = {
    type: "array",
    uniqueItems: true,
    items
  };
  if (def.minSize) {
    setResponseValueAndErrors(schema, "minItems", def.minSize.value, def.minSize.message, refs);
  }
  if (def.maxSize) {
    setResponseValueAndErrors(schema, "maxItems", def.maxSize.value, def.maxSize.message, refs);
  }
  return schema;
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/tuple.js
function parseTupleDef(def, refs) {
  if (def.rest) {
    return {
      type: "array",
      minItems: def.items.length,
      items: def.items.map((x, i) => parseDef(x._def, {
        ...refs,
        currentPath: [...refs.currentPath, "items", `${i}`]
      })).reduce((acc, x) => x === void 0 ? acc : [...acc, x], []),
      additionalItems: parseDef(def.rest._def, {
        ...refs,
        currentPath: [...refs.currentPath, "additionalItems"]
      })
    };
  } else {
    return {
      type: "array",
      minItems: def.items.length,
      maxItems: def.items.length,
      items: def.items.map((x, i) => parseDef(x._def, {
        ...refs,
        currentPath: [...refs.currentPath, "items", `${i}`]
      })).reduce((acc, x) => x === void 0 ? acc : [...acc, x], [])
    };
  }
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/undefined.js
function parseUndefinedDef(refs) {
  return {
    not: parseAnyDef(refs)
  };
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/unknown.js
function parseUnknownDef(refs) {
  return parseAnyDef(refs);
}

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parsers/readonly.js
var parseReadonlyDef = (def, refs) => {
  return parseDef(def.innerType._def, refs);
};

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/selectParser.js
var selectParser = (def, typeName, refs) => {
  switch (typeName) {
    case ZodFirstPartyTypeKind.ZodString:
      return parseStringDef(def, refs);
    case ZodFirstPartyTypeKind.ZodNumber:
      return parseNumberDef(def, refs);
    case ZodFirstPartyTypeKind.ZodObject:
      return parseObjectDef(def, refs);
    case ZodFirstPartyTypeKind.ZodBigInt:
      return parseBigintDef(def, refs);
    case ZodFirstPartyTypeKind.ZodBoolean:
      return parseBooleanDef();
    case ZodFirstPartyTypeKind.ZodDate:
      return parseDateDef(def, refs);
    case ZodFirstPartyTypeKind.ZodUndefined:
      return parseUndefinedDef(refs);
    case ZodFirstPartyTypeKind.ZodNull:
      return parseNullDef(refs);
    case ZodFirstPartyTypeKind.ZodArray:
      return parseArrayDef(def, refs);
    case ZodFirstPartyTypeKind.ZodUnion:
    case ZodFirstPartyTypeKind.ZodDiscriminatedUnion:
      return parseUnionDef(def, refs);
    case ZodFirstPartyTypeKind.ZodIntersection:
      return parseIntersectionDef(def, refs);
    case ZodFirstPartyTypeKind.ZodTuple:
      return parseTupleDef(def, refs);
    case ZodFirstPartyTypeKind.ZodRecord:
      return parseRecordDef(def, refs);
    case ZodFirstPartyTypeKind.ZodLiteral:
      return parseLiteralDef(def, refs);
    case ZodFirstPartyTypeKind.ZodEnum:
      return parseEnumDef(def);
    case ZodFirstPartyTypeKind.ZodNativeEnum:
      return parseNativeEnumDef(def);
    case ZodFirstPartyTypeKind.ZodNullable:
      return parseNullableDef(def, refs);
    case ZodFirstPartyTypeKind.ZodOptional:
      return parseOptionalDef(def, refs);
    case ZodFirstPartyTypeKind.ZodMap:
      return parseMapDef(def, refs);
    case ZodFirstPartyTypeKind.ZodSet:
      return parseSetDef(def, refs);
    case ZodFirstPartyTypeKind.ZodLazy:
      return () => def.getter()._def;
    case ZodFirstPartyTypeKind.ZodPromise:
      return parsePromiseDef(def, refs);
    case ZodFirstPartyTypeKind.ZodNaN:
    case ZodFirstPartyTypeKind.ZodNever:
      return parseNeverDef(refs);
    case ZodFirstPartyTypeKind.ZodEffects:
      return parseEffectsDef(def, refs);
    case ZodFirstPartyTypeKind.ZodAny:
      return parseAnyDef(refs);
    case ZodFirstPartyTypeKind.ZodUnknown:
      return parseUnknownDef(refs);
    case ZodFirstPartyTypeKind.ZodDefault:
      return parseDefaultDef(def, refs);
    case ZodFirstPartyTypeKind.ZodBranded:
      return parseBrandedDef(def, refs);
    case ZodFirstPartyTypeKind.ZodReadonly:
      return parseReadonlyDef(def, refs);
    case ZodFirstPartyTypeKind.ZodCatch:
      return parseCatchDef(def, refs);
    case ZodFirstPartyTypeKind.ZodPipeline:
      return parsePipelineDef(def, refs);
    case ZodFirstPartyTypeKind.ZodFunction:
    case ZodFirstPartyTypeKind.ZodVoid:
    case ZodFirstPartyTypeKind.ZodSymbol:
      return void 0;
    default:
      return /* @__PURE__ */ ((_) => void 0)(typeName);
  }
};

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/parseDef.js
function parseDef(def, refs, forceResolution = false) {
  const seenItem = refs.seen.get(def);
  if (refs.override) {
    const overrideResult = refs.override?.(def, refs, seenItem, forceResolution);
    if (overrideResult !== ignoreOverride) {
      return overrideResult;
    }
  }
  if (seenItem && !forceResolution) {
    const seenSchema = get$ref(seenItem, refs);
    if (seenSchema !== void 0) {
      return seenSchema;
    }
  }
  const newItem = { def, path: refs.currentPath, jsonSchema: void 0 };
  refs.seen.set(def, newItem);
  const jsonSchemaOrGetter = selectParser(def, def.typeName, refs);
  const jsonSchema = typeof jsonSchemaOrGetter === "function" ? parseDef(jsonSchemaOrGetter(), refs) : jsonSchemaOrGetter;
  if (jsonSchema) {
    addMeta(def, refs, jsonSchema);
  }
  if (refs.postProcess) {
    const postProcessResult = refs.postProcess(jsonSchema, def, refs);
    newItem.jsonSchema = jsonSchema;
    return postProcessResult;
  }
  newItem.jsonSchema = jsonSchema;
  return jsonSchema;
}
var get$ref = (item, refs) => {
  switch (refs.$refStrategy) {
    case "root":
      return { $ref: item.path.join("/") };
    case "relative":
      return { $ref: getRelativePath(refs.currentPath, item.path) };
    case "none":
    case "seen": {
      if (item.path.length < refs.currentPath.length && item.path.every((value, index) => refs.currentPath[index] === value)) {
        console.warn(`Recursive reference detected at ${refs.currentPath.join("/")}! Defaulting to any`);
        return parseAnyDef(refs);
      }
      return refs.$refStrategy === "seen" ? parseAnyDef(refs) : void 0;
    }
  }
};
var addMeta = (def, refs, jsonSchema) => {
  if (def.description) {
    jsonSchema.description = def.description;
    if (refs.markdownDescription) {
      jsonSchema.markdownDescription = def.description;
    }
  }
  return jsonSchema;
};

// node_modules/.pnpm/zod-to-json-schema@3.25.2_zod@3.25.76/node_modules/zod-to-json-schema/dist/esm/zodToJsonSchema.js
var zodToJsonSchema = (schema, options) => {
  const refs = getRefs(options);
  let definitions = typeof options === "object" && options.definitions ? Object.entries(options.definitions).reduce((acc, [name2, schema2]) => ({
    ...acc,
    [name2]: parseDef(schema2._def, {
      ...refs,
      currentPath: [...refs.basePath, refs.definitionPath, name2]
    }, true) ?? parseAnyDef(refs)
  }), {}) : void 0;
  const name = typeof options === "string" ? options : options?.nameStrategy === "title" ? void 0 : options?.name;
  const main = parseDef(schema._def, name === void 0 ? refs : {
    ...refs,
    currentPath: [...refs.basePath, refs.definitionPath, name]
  }, false) ?? parseAnyDef(refs);
  const title = typeof options === "object" && options.name !== void 0 && options.nameStrategy === "title" ? options.name : void 0;
  if (title !== void 0) {
    main.title = title;
  }
  if (refs.flags.hasReferencedOpenAiAnyType) {
    if (!definitions) {
      definitions = {};
    }
    if (!definitions[refs.openAiAnyTypeName]) {
      definitions[refs.openAiAnyTypeName] = {
        // Skipping "object" as no properties can be defined and additionalProperties must be "false"
        type: ["string", "number", "integer", "boolean", "array", "null"],
        items: {
          $ref: refs.$refStrategy === "relative" ? "1" : [
            ...refs.basePath,
            refs.definitionPath,
            refs.openAiAnyTypeName
          ].join("/")
        }
      };
    }
  }
  const combined = name === void 0 ? definitions ? {
    ...main,
    [refs.definitionPath]: definitions
  } : main : {
    $ref: [
      ...refs.$refStrategy === "relative" ? [] : refs.basePath,
      refs.definitionPath,
      name
    ].join("/"),
    [refs.definitionPath]: {
      ...definitions,
      [name]: main
    }
  };
  if (refs.target === "jsonSchema7") {
    combined.$schema = "http://json-schema.org/draft-07/schema#";
  } else if (refs.target === "jsonSchema2019-09" || refs.target === "openAi") {
    combined.$schema = "https://json-schema.org/draft/2019-09/schema#";
  }
  if (refs.target === "openAi" && ("anyOf" in combined || "oneOf" in combined || "allOf" in combined || "type" in combined && Array.isArray(combined.type))) {
    console.warn("Warning: OpenAI may not support schemas with unions as roots! Try wrapping it in an object property.");
  }
  return combined;
};

// node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@3.25.76/node_modules/@modelcontextprotocol/sdk/dist/esm/server/zod-json-schema-compat.js
function mapMiniTarget(t) {
  if (!t)
    return "draft-7";
  if (t === "jsonSchema7" || t === "draft-7")
    return "draft-7";
  if (t === "jsonSchema2019-09" || t === "draft-2020-12")
    return "draft-2020-12";
  return "draft-7";
}
function toJsonSchemaCompat(schema, opts) {
  if (isZ4Schema(schema)) {
    return toJSONSchema(schema, {
      target: mapMiniTarget(opts?.target),
      io: opts?.pipeStrategy ?? "input"
    });
  }
  return zodToJsonSchema(schema, {
    strictUnions: opts?.strictUnions ?? true,
    pipeStrategy: opts?.pipeStrategy ?? "input"
  });
}
function getMethodLiteral(schema) {
  const shape = getObjectShape(schema);
  const methodSchema = shape?.method;
  if (!methodSchema) {
    throw new Error("Schema is missing a method literal");
  }
  const value = getLiteralValue(methodSchema);
  if (typeof value !== "string") {
    throw new Error("Schema method literal must be a string");
  }
  return value;
}
function parseWithCompat(schema, data) {
  const result = safeParse2(schema, data);
  if (!result.success) {
    throw result.error;
  }
  return result.data;
}

// node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@3.25.76/node_modules/@modelcontextprotocol/sdk/dist/esm/shared/protocol.js
var DEFAULT_REQUEST_TIMEOUT_MSEC = 6e4;
var Protocol = class {
  constructor(_options) {
    this._options = _options;
    this._requestMessageId = 0;
    this._requestHandlers = /* @__PURE__ */ new Map();
    this._requestHandlerAbortControllers = /* @__PURE__ */ new Map();
    this._notificationHandlers = /* @__PURE__ */ new Map();
    this._responseHandlers = /* @__PURE__ */ new Map();
    this._progressHandlers = /* @__PURE__ */ new Map();
    this._timeoutInfo = /* @__PURE__ */ new Map();
    this._pendingDebouncedNotifications = /* @__PURE__ */ new Set();
    this._taskProgressTokens = /* @__PURE__ */ new Map();
    this._requestResolvers = /* @__PURE__ */ new Map();
    this.setNotificationHandler(CancelledNotificationSchema, (notification) => {
      this._oncancel(notification);
    });
    this.setNotificationHandler(ProgressNotificationSchema, (notification) => {
      this._onprogress(notification);
    });
    this.setRequestHandler(
      PingRequestSchema,
      // Automatic pong by default.
      (_request) => ({})
    );
    this._taskStore = _options?.taskStore;
    this._taskMessageQueue = _options?.taskMessageQueue;
    if (this._taskStore) {
      this.setRequestHandler(GetTaskRequestSchema, async (request, extra) => {
        const task = await this._taskStore.getTask(request.params.taskId, extra.sessionId);
        if (!task) {
          throw new McpError(ErrorCode.InvalidParams, "Failed to retrieve task: Task not found");
        }
        return {
          ...task
        };
      });
      this.setRequestHandler(GetTaskPayloadRequestSchema, async (request, extra) => {
        const handleTaskResult = async () => {
          const taskId = request.params.taskId;
          if (!await this._taskStore.getTask(taskId, extra.sessionId)) {
            throw new McpError(ErrorCode.InvalidParams, `Task not found: ${taskId}`);
          }
          if (this._taskMessageQueue) {
            let queuedMessage;
            while (queuedMessage = await this._taskMessageQueue.dequeue(taskId, extra.sessionId)) {
              if (queuedMessage.type === "response" || queuedMessage.type === "error") {
                const message = queuedMessage.message;
                const requestId = message.id;
                const resolver = this._requestResolvers.get(requestId);
                if (resolver) {
                  this._requestResolvers.delete(requestId);
                  if (queuedMessage.type === "response") {
                    resolver(message);
                  } else {
                    const errorMessage = message;
                    const error2 = new McpError(errorMessage.error.code, errorMessage.error.message, errorMessage.error.data);
                    resolver(error2);
                  }
                } else {
                  const messageType = queuedMessage.type === "response" ? "Response" : "Error";
                  this._onerror(new Error(`${messageType} handler missing for request ${requestId}`));
                }
                continue;
              }
              await this._transport?.send(queuedMessage.message, { relatedRequestId: extra.requestId });
            }
          }
          const task = await this._taskStore.getTask(taskId, extra.sessionId);
          if (!task) {
            throw new McpError(ErrorCode.InvalidParams, `Task not found: ${taskId}`);
          }
          if (!isTerminal(task.status)) {
            await this._waitForTaskUpdate(taskId, extra.signal, extra.sessionId);
            return await handleTaskResult();
          }
          if (isTerminal(task.status)) {
            const result = await this._taskStore.getTaskResult(taskId, extra.sessionId);
            this._clearTaskQueue(taskId, extra.sessionId);
            return {
              ...result,
              _meta: {
                ...result._meta,
                [RELATED_TASK_META_KEY]: {
                  taskId
                }
              }
            };
          }
          return await handleTaskResult();
        };
        return await handleTaskResult();
      });
      this.setRequestHandler(ListTasksRequestSchema, async (request, extra) => {
        try {
          const { tasks, nextCursor } = await this._taskStore.listTasks(request.params?.cursor, extra.sessionId);
          return {
            tasks,
            nextCursor,
            _meta: {}
          };
        } catch (error2) {
          throw new McpError(ErrorCode.InvalidParams, `Failed to list tasks: ${error2 instanceof Error ? error2.message : String(error2)}`);
        }
      });
      this.setRequestHandler(CancelTaskRequestSchema, async (request, extra) => {
        try {
          const task = await this._taskStore.getTask(request.params.taskId, extra.sessionId);
          if (!task) {
            throw new McpError(ErrorCode.InvalidParams, `Task not found: ${request.params.taskId}`);
          }
          if (isTerminal(task.status)) {
            throw new McpError(ErrorCode.InvalidParams, `Cannot cancel task in terminal status: ${task.status}`);
          }
          await this._taskStore.updateTaskStatus(request.params.taskId, "cancelled", "Client cancelled task execution.", extra.sessionId);
          this._clearTaskQueue(request.params.taskId, extra.sessionId);
          const cancelledTask = await this._taskStore.getTask(request.params.taskId, extra.sessionId);
          if (!cancelledTask) {
            throw new McpError(ErrorCode.InvalidParams, `Task not found after cancellation: ${request.params.taskId}`);
          }
          return {
            _meta: {},
            ...cancelledTask
          };
        } catch (error2) {
          if (error2 instanceof McpError) {
            throw error2;
          }
          throw new McpError(ErrorCode.InvalidRequest, `Failed to cancel task: ${error2 instanceof Error ? error2.message : String(error2)}`);
        }
      });
    }
  }
  async _oncancel(notification) {
    if (!notification.params.requestId) {
      return;
    }
    const controller = this._requestHandlerAbortControllers.get(notification.params.requestId);
    controller?.abort(notification.params.reason);
  }
  _setupTimeout(messageId, timeout, maxTotalTimeout, onTimeout, resetTimeoutOnProgress = false) {
    this._timeoutInfo.set(messageId, {
      timeoutId: setTimeout(onTimeout, timeout),
      startTime: Date.now(),
      timeout,
      maxTotalTimeout,
      resetTimeoutOnProgress,
      onTimeout
    });
  }
  _resetTimeout(messageId) {
    const info = this._timeoutInfo.get(messageId);
    if (!info)
      return false;
    const totalElapsed = Date.now() - info.startTime;
    if (info.maxTotalTimeout && totalElapsed >= info.maxTotalTimeout) {
      this._timeoutInfo.delete(messageId);
      throw McpError.fromError(ErrorCode.RequestTimeout, "Maximum total timeout exceeded", {
        maxTotalTimeout: info.maxTotalTimeout,
        totalElapsed
      });
    }
    clearTimeout(info.timeoutId);
    info.timeoutId = setTimeout(info.onTimeout, info.timeout);
    return true;
  }
  _cleanupTimeout(messageId) {
    const info = this._timeoutInfo.get(messageId);
    if (info) {
      clearTimeout(info.timeoutId);
      this._timeoutInfo.delete(messageId);
    }
  }
  /**
   * Attaches to the given transport, starts it, and starts listening for messages.
   *
   * The Protocol object assumes ownership of the Transport, replacing any callbacks that have already been set, and expects that it is the only user of the Transport instance going forward.
   */
  async connect(transport) {
    if (this._transport) {
      throw new Error("Already connected to a transport. Call close() before connecting to a new transport, or use a separate Protocol instance per connection.");
    }
    this._transport = transport;
    const _onclose = this.transport?.onclose;
    this._transport.onclose = () => {
      _onclose?.();
      this._onclose();
    };
    const _onerror = this.transport?.onerror;
    this._transport.onerror = (error2) => {
      _onerror?.(error2);
      this._onerror(error2);
    };
    const _onmessage = this._transport?.onmessage;
    this._transport.onmessage = (message, extra) => {
      _onmessage?.(message, extra);
      if (isJSONRPCResultResponse(message) || isJSONRPCErrorResponse(message)) {
        this._onresponse(message);
      } else if (isJSONRPCRequest(message)) {
        this._onrequest(message, extra);
      } else if (isJSONRPCNotification(message)) {
        this._onnotification(message);
      } else {
        this._onerror(new Error(`Unknown message type: ${JSON.stringify(message)}`));
      }
    };
    await this._transport.start();
  }
  _onclose() {
    const responseHandlers = this._responseHandlers;
    this._responseHandlers = /* @__PURE__ */ new Map();
    this._progressHandlers.clear();
    this._taskProgressTokens.clear();
    this._pendingDebouncedNotifications.clear();
    for (const info of this._timeoutInfo.values()) {
      clearTimeout(info.timeoutId);
    }
    this._timeoutInfo.clear();
    for (const controller of this._requestHandlerAbortControllers.values()) {
      controller.abort();
    }
    this._requestHandlerAbortControllers.clear();
    const error2 = McpError.fromError(ErrorCode.ConnectionClosed, "Connection closed");
    this._transport = void 0;
    this.onclose?.();
    for (const handler of responseHandlers.values()) {
      handler(error2);
    }
  }
  _onerror(error2) {
    this.onerror?.(error2);
  }
  _onnotification(notification) {
    const handler = this._notificationHandlers.get(notification.method) ?? this.fallbackNotificationHandler;
    if (handler === void 0) {
      return;
    }
    Promise.resolve().then(() => handler(notification)).catch((error2) => this._onerror(new Error(`Uncaught error in notification handler: ${error2}`)));
  }
  _onrequest(request, extra) {
    const handler = this._requestHandlers.get(request.method) ?? this.fallbackRequestHandler;
    const capturedTransport = this._transport;
    const relatedTaskId = request.params?._meta?.[RELATED_TASK_META_KEY]?.taskId;
    const sessionId = capturedTransport?.sessionId;
    const store = this._taskStore;
    let relatedTaskFound = true;
    let relatedTaskLookup;
    if (relatedTaskId && store && this._taskMessageQueue && sessionId !== void 0) {
      relatedTaskFound = false;
      relatedTaskLookup = (async () => {
        if (!await store.getTask(relatedTaskId, sessionId)) {
          throw new McpError(ErrorCode.InvalidParams, `Task not found: ${relatedTaskId}`);
        }
        relatedTaskFound = true;
      })();
    }
    if (handler === void 0) {
      const errorResponse = {
        jsonrpc: "2.0",
        id: request.id,
        error: {
          code: ErrorCode.MethodNotFound,
          message: "Method not found"
        }
      };
      if (relatedTaskId && relatedTaskLookup) {
        const queuedError = { type: "error", message: errorResponse, timestamp: Date.now() };
        relatedTaskLookup.then(() => this._enqueueTaskMessage(relatedTaskId, queuedError, sessionId), () => capturedTransport?.send(errorResponse)).catch((error2) => this._onerror(new Error(`Failed to send an error response: ${error2}`)));
      } else if (relatedTaskId && this._taskMessageQueue) {
        this._enqueueTaskMessage(relatedTaskId, {
          type: "error",
          message: errorResponse,
          timestamp: Date.now()
        }, capturedTransport?.sessionId).catch((error2) => this._onerror(new Error(`Failed to enqueue error response: ${error2}`)));
      } else {
        capturedTransport?.send(errorResponse).catch((error2) => this._onerror(new Error(`Failed to send an error response: ${error2}`)));
      }
      return;
    }
    const abortController = new AbortController();
    this._requestHandlerAbortControllers.set(request.id, abortController);
    const taskCreationParams = isTaskAugmentedRequestParams(request.params) ? request.params.task : void 0;
    const taskStore = this._taskStore ? this.requestTaskStore(request, capturedTransport?.sessionId) : void 0;
    const fullExtra = {
      signal: abortController.signal,
      sessionId: capturedTransport?.sessionId,
      _meta: request.params?._meta,
      sendNotification: async (notification) => {
        if (abortController.signal.aborted)
          return;
        const notificationOptions = { relatedRequestId: request.id };
        if (relatedTaskId) {
          notificationOptions.relatedTask = { taskId: relatedTaskId };
        }
        await this.notification(notification, notificationOptions);
      },
      sendRequest: async (r, resultSchema, options) => {
        if (abortController.signal.aborted) {
          throw new McpError(ErrorCode.ConnectionClosed, "Request was cancelled");
        }
        const requestOptions = { ...options, relatedRequestId: request.id };
        if (relatedTaskId && !requestOptions.relatedTask) {
          requestOptions.relatedTask = { taskId: relatedTaskId };
        }
        const effectiveTaskId = requestOptions.relatedTask?.taskId ?? relatedTaskId;
        if (effectiveTaskId && taskStore) {
          await taskStore.updateTaskStatus(effectiveTaskId, "input_required");
        }
        return await this.request(r, resultSchema, requestOptions);
      },
      authInfo: extra?.authInfo,
      requestId: request.id,
      requestInfo: extra?.requestInfo,
      taskId: relatedTaskId,
      taskStore,
      taskRequestedTtl: taskCreationParams?.ttl,
      closeSSEStream: extra?.closeSSEStream,
      closeStandaloneSSEStream: extra?.closeStandaloneSSEStream
    };
    (relatedTaskLookup ?? Promise.resolve()).then(() => {
      if (relatedTaskLookup && abortController.signal.aborted) {
        throw new McpError(ErrorCode.ConnectionClosed, "Request was cancelled");
      }
      if (taskCreationParams) {
        this.assertTaskHandlerCapability(request.method);
      }
    }).then(() => handler(request, fullExtra)).then(async (result) => {
      if (abortController.signal.aborted) {
        return;
      }
      const response = {
        result,
        jsonrpc: "2.0",
        id: request.id
      };
      if (relatedTaskId && this._taskMessageQueue) {
        await this._enqueueTaskMessage(relatedTaskId, {
          type: "response",
          message: response,
          timestamp: Date.now()
        }, capturedTransport?.sessionId);
      } else {
        await capturedTransport?.send(response);
      }
    }, async (error2) => {
      if (abortController.signal.aborted) {
        return;
      }
      const errorResponse = {
        jsonrpc: "2.0",
        id: request.id,
        error: {
          code: Number.isSafeInteger(error2["code"]) ? error2["code"] : ErrorCode.InternalError,
          message: error2.message ?? "Internal error",
          ...error2["data"] !== void 0 && { data: error2["data"] }
        }
      };
      if (relatedTaskId && this._taskMessageQueue && relatedTaskFound) {
        await this._enqueueTaskMessage(relatedTaskId, {
          type: "error",
          message: errorResponse,
          timestamp: Date.now()
        }, capturedTransport?.sessionId);
      } else {
        await capturedTransport?.send(errorResponse);
      }
    }).catch((error2) => this._onerror(new Error(`Failed to send response: ${error2}`))).finally(() => {
      if (this._requestHandlerAbortControllers.get(request.id) === abortController) {
        this._requestHandlerAbortControllers.delete(request.id);
      }
    });
  }
  _onprogress(notification) {
    const { progressToken, ...params } = notification.params;
    const messageId = Number(progressToken);
    const handler = this._progressHandlers.get(messageId);
    if (!handler) {
      this._onerror(new Error(`Received a progress notification for an unknown token: ${JSON.stringify(notification)}`));
      return;
    }
    const responseHandler = this._responseHandlers.get(messageId);
    const timeoutInfo = this._timeoutInfo.get(messageId);
    if (timeoutInfo && responseHandler && timeoutInfo.resetTimeoutOnProgress) {
      try {
        this._resetTimeout(messageId);
      } catch (error2) {
        this._responseHandlers.delete(messageId);
        this._progressHandlers.delete(messageId);
        this._cleanupTimeout(messageId);
        responseHandler(error2);
        return;
      }
    }
    handler(params);
  }
  _onresponse(response) {
    const messageId = Number(response.id);
    const resolver = this._requestResolvers.get(messageId);
    if (resolver) {
      this._requestResolvers.delete(messageId);
      if (isJSONRPCResultResponse(response)) {
        resolver(response);
      } else {
        const error2 = new McpError(response.error.code, response.error.message, response.error.data);
        resolver(error2);
      }
      return;
    }
    const handler = this._responseHandlers.get(messageId);
    if (handler === void 0) {
      this._onerror(new Error(`Received a response for an unknown message ID: ${JSON.stringify(response)}`));
      return;
    }
    this._responseHandlers.delete(messageId);
    this._cleanupTimeout(messageId);
    let isTaskResponse = false;
    if (isJSONRPCResultResponse(response) && response.result && typeof response.result === "object") {
      const result = response.result;
      if (result.task && typeof result.task === "object") {
        const task = result.task;
        if (typeof task.taskId === "string") {
          isTaskResponse = true;
          this._taskProgressTokens.set(task.taskId, messageId);
        }
      }
    }
    if (!isTaskResponse) {
      this._progressHandlers.delete(messageId);
    }
    if (isJSONRPCResultResponse(response)) {
      handler(response);
    } else {
      const error2 = McpError.fromError(response.error.code, response.error.message, response.error.data);
      handler(error2);
    }
  }
  get transport() {
    return this._transport;
  }
  /**
   * Closes the connection.
   */
  async close() {
    await this._transport?.close();
  }
  /**
   * Sends a request and returns an AsyncGenerator that yields response messages.
   * The generator is guaranteed to end with either a 'result' or 'error' message.
   *
   * @example
   * ```typescript
   * const stream = protocol.requestStream(request, resultSchema, options);
   * for await (const message of stream) {
   *   switch (message.type) {
   *     case 'taskCreated':
   *       console.log('Task created:', message.task.taskId);
   *       break;
   *     case 'taskStatus':
   *       console.log('Task status:', message.task.status);
   *       break;
   *     case 'result':
   *       console.log('Final result:', message.result);
   *       break;
   *     case 'error':
   *       console.error('Error:', message.error);
   *       break;
   *   }
   * }
   * ```
   *
   * @experimental Use `client.experimental.tasks.requestStream()` to access this method.
   */
  async *requestStream(request, resultSchema, options) {
    const { task } = options ?? {};
    if (!task) {
      try {
        const result = await this.request(request, resultSchema, options);
        yield { type: "result", result };
      } catch (error2) {
        yield {
          type: "error",
          error: error2 instanceof McpError ? error2 : new McpError(ErrorCode.InternalError, String(error2))
        };
      }
      return;
    }
    let taskId;
    try {
      const createResult = await this.request(request, CreateTaskResultSchema, options);
      if (createResult.task) {
        taskId = createResult.task.taskId;
        yield { type: "taskCreated", task: createResult.task };
      } else {
        throw new McpError(ErrorCode.InternalError, "Task creation did not return a task");
      }
      while (true) {
        const task2 = await this.getTask({ taskId }, options);
        yield { type: "taskStatus", task: task2 };
        if (isTerminal(task2.status)) {
          if (task2.status === "completed") {
            const result = await this.getTaskResult({ taskId }, resultSchema, options);
            yield { type: "result", result };
          } else if (task2.status === "failed") {
            yield {
              type: "error",
              error: new McpError(ErrorCode.InternalError, `Task ${taskId} failed`)
            };
          } else if (task2.status === "cancelled") {
            yield {
              type: "error",
              error: new McpError(ErrorCode.InternalError, `Task ${taskId} was cancelled`)
            };
          }
          return;
        }
        if (task2.status === "input_required") {
          const result = await this.getTaskResult({ taskId }, resultSchema, options);
          yield { type: "result", result };
          return;
        }
        const pollInterval = task2.pollInterval ?? this._options?.defaultTaskPollInterval ?? 1e3;
        await new Promise((resolve5) => setTimeout(resolve5, pollInterval));
        options?.signal?.throwIfAborted();
      }
    } catch (error2) {
      yield {
        type: "error",
        error: error2 instanceof McpError ? error2 : new McpError(ErrorCode.InternalError, String(error2))
      };
    }
  }
  /**
   * Sends a request and waits for a response.
   *
   * Do not use this method to emit notifications! Use notification() instead.
   */
  request(request, resultSchema, options) {
    const { relatedRequestId, resumptionToken, onresumptiontoken, task, relatedTask } = options ?? {};
    return new Promise((resolve5, reject) => {
      const earlyReject = (error2) => {
        reject(error2);
      };
      if (!this._transport) {
        earlyReject(new Error("Not connected"));
        return;
      }
      if (this._options?.enforceStrictCapabilities === true) {
        try {
          this.assertCapabilityForMethod(request.method);
          if (task) {
            this.assertTaskCapability(request.method);
          }
        } catch (e) {
          earlyReject(e);
          return;
        }
      }
      options?.signal?.throwIfAborted();
      const messageId = this._requestMessageId++;
      const jsonrpcRequest = {
        ...request,
        jsonrpc: "2.0",
        id: messageId
      };
      if (options?.onprogress) {
        this._progressHandlers.set(messageId, options.onprogress);
        jsonrpcRequest.params = {
          ...request.params,
          _meta: {
            ...request.params?._meta || {},
            progressToken: messageId
          }
        };
      }
      if (task) {
        jsonrpcRequest.params = {
          ...jsonrpcRequest.params,
          task
        };
      }
      if (relatedTask) {
        jsonrpcRequest.params = {
          ...jsonrpcRequest.params,
          _meta: {
            ...jsonrpcRequest.params?._meta || {},
            [RELATED_TASK_META_KEY]: relatedTask
          }
        };
      }
      const cancel = (reason) => {
        this._responseHandlers.delete(messageId);
        this._progressHandlers.delete(messageId);
        this._cleanupTimeout(messageId);
        this._transport?.send({
          jsonrpc: "2.0",
          method: "notifications/cancelled",
          params: {
            requestId: messageId,
            reason: String(reason)
          }
        }, { relatedRequestId, resumptionToken, onresumptiontoken }).catch((error3) => this._onerror(new Error(`Failed to send cancellation: ${error3}`)));
        const error2 = reason instanceof McpError ? reason : new McpError(ErrorCode.RequestTimeout, String(reason));
        reject(error2);
      };
      this._responseHandlers.set(messageId, (response) => {
        if (options?.signal?.aborted) {
          return;
        }
        if (response instanceof Error) {
          return reject(response);
        }
        try {
          const parseResult = safeParse2(resultSchema, response.result);
          if (!parseResult.success) {
            reject(parseResult.error);
          } else {
            resolve5(parseResult.data);
          }
        } catch (error2) {
          reject(error2);
        }
      });
      options?.signal?.addEventListener("abort", () => {
        cancel(options?.signal?.reason);
      });
      const timeout = options?.timeout ?? DEFAULT_REQUEST_TIMEOUT_MSEC;
      const timeoutHandler = () => cancel(McpError.fromError(ErrorCode.RequestTimeout, "Request timed out", { timeout }));
      this._setupTimeout(messageId, timeout, options?.maxTotalTimeout, timeoutHandler, options?.resetTimeoutOnProgress ?? false);
      const relatedTaskId = relatedTask?.taskId;
      if (relatedTaskId) {
        const responseResolver = (response) => {
          const handler = this._responseHandlers.get(messageId);
          if (handler) {
            handler(response);
          } else {
            this._onerror(new Error(`Response handler missing for side-channeled request ${messageId}`));
          }
        };
        this._requestResolvers.set(messageId, responseResolver);
        this._enqueueTaskMessage(relatedTaskId, {
          type: "request",
          message: jsonrpcRequest,
          timestamp: Date.now()
        }).catch((error2) => {
          this._cleanupTimeout(messageId);
          reject(error2);
        });
      } else {
        this._transport.send(jsonrpcRequest, { relatedRequestId, resumptionToken, onresumptiontoken }).catch((error2) => {
          this._cleanupTimeout(messageId);
          reject(error2);
        });
      }
    });
  }
  /**
   * Gets the current status of a task.
   *
   * @experimental Use `client.experimental.tasks.getTask()` to access this method.
   */
  async getTask(params, options) {
    return this.request({ method: "tasks/get", params }, GetTaskResultSchema, options);
  }
  /**
   * Retrieves the result of a completed task.
   *
   * @experimental Use `client.experimental.tasks.getTaskResult()` to access this method.
   */
  async getTaskResult(params, resultSchema, options) {
    return this.request({ method: "tasks/result", params }, resultSchema, options);
  }
  /**
   * Lists tasks, optionally starting from a pagination cursor.
   *
   * @experimental Use `client.experimental.tasks.listTasks()` to access this method.
   */
  async listTasks(params, options) {
    return this.request({ method: "tasks/list", params }, ListTasksResultSchema, options);
  }
  /**
   * Cancels a specific task.
   *
   * @experimental Use `client.experimental.tasks.cancelTask()` to access this method.
   */
  async cancelTask(params, options) {
    return this.request({ method: "tasks/cancel", params }, CancelTaskResultSchema, options);
  }
  /**
   * Emits a notification, which is a one-way message that does not expect a response.
   */
  async notification(notification, options) {
    if (!this._transport) {
      throw new Error("Not connected");
    }
    this.assertNotificationCapability(notification.method);
    const relatedTaskId = options?.relatedTask?.taskId;
    if (relatedTaskId) {
      const jsonrpcNotification2 = {
        ...notification,
        jsonrpc: "2.0",
        params: {
          ...notification.params,
          _meta: {
            ...notification.params?._meta || {},
            [RELATED_TASK_META_KEY]: options.relatedTask
          }
        }
      };
      await this._enqueueTaskMessage(relatedTaskId, {
        type: "notification",
        message: jsonrpcNotification2,
        timestamp: Date.now()
      });
      return;
    }
    const debouncedMethods = this._options?.debouncedNotificationMethods ?? [];
    const canDebounce = debouncedMethods.includes(notification.method) && !notification.params && !options?.relatedRequestId && !options?.relatedTask;
    if (canDebounce) {
      if (this._pendingDebouncedNotifications.has(notification.method)) {
        return;
      }
      this._pendingDebouncedNotifications.add(notification.method);
      Promise.resolve().then(() => {
        this._pendingDebouncedNotifications.delete(notification.method);
        if (!this._transport) {
          return;
        }
        let jsonrpcNotification2 = {
          ...notification,
          jsonrpc: "2.0"
        };
        if (options?.relatedTask) {
          jsonrpcNotification2 = {
            ...jsonrpcNotification2,
            params: {
              ...jsonrpcNotification2.params,
              _meta: {
                ...jsonrpcNotification2.params?._meta || {},
                [RELATED_TASK_META_KEY]: options.relatedTask
              }
            }
          };
        }
        this._transport?.send(jsonrpcNotification2, options).catch((error2) => this._onerror(error2));
      });
      return;
    }
    let jsonrpcNotification = {
      ...notification,
      jsonrpc: "2.0"
    };
    if (options?.relatedTask) {
      jsonrpcNotification = {
        ...jsonrpcNotification,
        params: {
          ...jsonrpcNotification.params,
          _meta: {
            ...jsonrpcNotification.params?._meta || {},
            [RELATED_TASK_META_KEY]: options.relatedTask
          }
        }
      };
    }
    await this._transport.send(jsonrpcNotification, options);
  }
  /**
   * Registers a handler to invoke when this protocol object receives a request with the given method.
   *
   * Note that this will replace any previous request handler for the same method.
   */
  setRequestHandler(requestSchema, handler) {
    const method = getMethodLiteral(requestSchema);
    this.assertRequestHandlerCapability(method);
    this._requestHandlers.set(method, (request, extra) => {
      const parsed = parseWithCompat(requestSchema, request);
      return Promise.resolve(handler(parsed, extra));
    });
  }
  /**
   * Removes the request handler for the given method.
   */
  removeRequestHandler(method) {
    this._requestHandlers.delete(method);
  }
  /**
   * Asserts that a request handler has not already been set for the given method, in preparation for a new one being automatically installed.
   */
  assertCanSetRequestHandler(method) {
    if (this._requestHandlers.has(method)) {
      throw new Error(`A request handler for ${method} already exists, which would be overridden`);
    }
  }
  /**
   * Registers a handler to invoke when this protocol object receives a notification with the given method.
   *
   * Note that this will replace any previous notification handler for the same method.
   */
  setNotificationHandler(notificationSchema, handler) {
    const method = getMethodLiteral(notificationSchema);
    this._notificationHandlers.set(method, (notification) => {
      const parsed = parseWithCompat(notificationSchema, notification);
      return Promise.resolve(handler(parsed));
    });
  }
  /**
   * Removes the notification handler for the given method.
   */
  removeNotificationHandler(method) {
    this._notificationHandlers.delete(method);
  }
  /**
   * Cleans up the progress handler associated with a task.
   * This should be called when a task reaches a terminal status.
   */
  _cleanupTaskProgressHandler(taskId) {
    const progressToken = this._taskProgressTokens.get(taskId);
    if (progressToken !== void 0) {
      this._progressHandlers.delete(progressToken);
      this._taskProgressTokens.delete(taskId);
    }
  }
  /**
   * Enqueues a task-related message for side-channel delivery via tasks/result.
   * @param taskId The task ID to associate the message with
   * @param message The message to enqueue
   * @param sessionId Optional session ID for binding the operation to a specific session
   * @throws Error if taskStore is not configured or if enqueue fails (e.g., queue overflow)
   *
   * Note: If enqueue fails, it's the TaskMessageQueue implementation's responsibility to handle
   * the error appropriately (e.g., by failing the task, logging, etc.). The Protocol layer
   * simply propagates the error.
   */
  async _enqueueTaskMessage(taskId, message, sessionId) {
    if (!this._taskStore || !this._taskMessageQueue) {
      throw new Error("Cannot enqueue task message: taskStore and taskMessageQueue are not configured");
    }
    const maxQueueSize = this._options?.maxTaskQueueSize;
    await this._taskMessageQueue.enqueue(taskId, message, sessionId ?? this._transport?.sessionId, maxQueueSize);
  }
  /**
   * Clears the message queue for a task and rejects any pending request resolvers.
   * @param taskId The task ID whose queue should be cleared
   * @param sessionId Optional session ID for binding the operation to a specific session
   */
  async _clearTaskQueue(taskId, sessionId) {
    if (this._taskMessageQueue) {
      const messages = await this._taskMessageQueue.dequeueAll(taskId, sessionId);
      for (const message of messages) {
        if (message.type === "request" && isJSONRPCRequest(message.message)) {
          const requestId = message.message.id;
          const resolver = this._requestResolvers.get(requestId);
          if (resolver) {
            resolver(new McpError(ErrorCode.InternalError, "Task cancelled or completed"));
            this._requestResolvers.delete(requestId);
          } else {
            this._onerror(new Error(`Resolver missing for request ${requestId} during task ${taskId} cleanup`));
          }
        }
      }
    }
  }
  /**
   * Waits for a task update (new messages or status change) with abort signal support.
   * Uses polling to check for updates at the task's configured poll interval.
   * @param taskId The task ID to wait for
   * @param signal Abort signal to cancel the wait
   * @param sessionId Session of the request that waits, passed to the task store
   * @returns Promise that resolves when an update occurs or rejects if aborted
   */
  async _waitForTaskUpdate(taskId, signal, sessionId) {
    let interval = this._options?.defaultTaskPollInterval ?? 1e3;
    try {
      const task = await this._taskStore?.getTask(taskId, sessionId);
      if (task?.pollInterval) {
        interval = task.pollInterval;
      }
    } catch {
    }
    return new Promise((resolve5, reject) => {
      if (signal.aborted) {
        reject(new McpError(ErrorCode.InvalidRequest, "Request cancelled"));
        return;
      }
      const timeoutId = setTimeout(resolve5, interval);
      signal.addEventListener("abort", () => {
        clearTimeout(timeoutId);
        reject(new McpError(ErrorCode.InvalidRequest, "Request cancelled"));
      }, { once: true });
    });
  }
  requestTaskStore(request, sessionId) {
    const taskStore = this._taskStore;
    if (!taskStore) {
      throw new Error("No task store configured");
    }
    return {
      createTask: async (taskParams) => {
        if (!request) {
          throw new Error("No request provided");
        }
        return await taskStore.createTask(taskParams, request.id, {
          method: request.method,
          params: request.params
        }, sessionId);
      },
      getTask: async (taskId) => {
        const task = await taskStore.getTask(taskId, sessionId);
        if (!task) {
          throw new McpError(ErrorCode.InvalidParams, "Failed to retrieve task: Task not found");
        }
        return task;
      },
      storeTaskResult: async (taskId, status, result) => {
        await taskStore.storeTaskResult(taskId, status, result, sessionId);
        const task = await taskStore.getTask(taskId, sessionId);
        if (task) {
          const notification = TaskStatusNotificationSchema.parse({
            method: "notifications/tasks/status",
            params: task
          });
          await this.notification(notification);
          if (isTerminal(task.status)) {
            this._cleanupTaskProgressHandler(taskId);
          }
        }
      },
      getTaskResult: (taskId) => {
        return taskStore.getTaskResult(taskId, sessionId);
      },
      updateTaskStatus: async (taskId, status, statusMessage) => {
        const task = await taskStore.getTask(taskId, sessionId);
        if (!task) {
          throw new McpError(ErrorCode.InvalidParams, `Task "${taskId}" not found - it may have been cleaned up`);
        }
        if (isTerminal(task.status)) {
          throw new McpError(ErrorCode.InvalidParams, `Cannot update task "${taskId}" from terminal status "${task.status}" to "${status}". Terminal states (completed, failed, cancelled) cannot transition to other states.`);
        }
        await taskStore.updateTaskStatus(taskId, status, statusMessage, sessionId);
        const updatedTask = await taskStore.getTask(taskId, sessionId);
        if (updatedTask) {
          const notification = TaskStatusNotificationSchema.parse({
            method: "notifications/tasks/status",
            params: updatedTask
          });
          await this.notification(notification);
          if (isTerminal(updatedTask.status)) {
            this._cleanupTaskProgressHandler(taskId);
          }
        }
      },
      listTasks: (cursor) => {
        return taskStore.listTasks(cursor, sessionId);
      }
    };
  }
};
function isPlainObject2(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function mergeCapabilities(base, additional) {
  const result = { ...base };
  for (const key in additional) {
    const k = key;
    const addValue = additional[k];
    if (addValue === void 0)
      continue;
    const baseValue = result[k];
    if (isPlainObject2(baseValue) && isPlainObject2(addValue)) {
      result[k] = { ...baseValue, ...addValue };
    } else {
      result[k] = addValue;
    }
  }
  return result;
}

// dsh-crew-stub:mcp-ajv-stub
var AjvJsonSchemaValidator = class {
  constructor() {
  }
  getValidator() {
    throw new Error("dsh-crew-x: JSON Schema elicitation validation (ajv) is disabled in the bundled MCP server.");
  }
};

// node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@3.25.76/node_modules/@modelcontextprotocol/sdk/dist/esm/experimental/tasks/server.js
var ExperimentalServerTasks = class {
  constructor(_server) {
    this._server = _server;
  }
  /**
   * Sends a request and returns an AsyncGenerator that yields response messages.
   * The generator is guaranteed to end with either a 'result' or 'error' message.
   *
   * This method provides streaming access to request processing, allowing you to
   * observe intermediate task status updates for task-augmented requests.
   *
   * @param request - The request to send
   * @param resultSchema - Zod schema for validating the result
   * @param options - Optional request options (timeout, signal, task creation params, etc.)
   * @returns AsyncGenerator that yields ResponseMessage objects
   *
   * @experimental
   */
  requestStream(request, resultSchema, options) {
    return this._server.requestStream(request, resultSchema, options);
  }
  /**
   * Sends a sampling request and returns an AsyncGenerator that yields response messages.
   * The generator is guaranteed to end with either a 'result' or 'error' message.
   *
   * For task-augmented requests, yields 'taskCreated' and 'taskStatus' messages
   * before the final result.
   *
   * @example
   * ```typescript
   * const stream = server.experimental.tasks.createMessageStream({
   *     messages: [{ role: 'user', content: { type: 'text', text: 'Hello' } }],
   *     maxTokens: 100
   * }, {
   *     onprogress: (progress) => {
   *         // Handle streaming tokens via progress notifications
   *         console.log('Progress:', progress.message);
   *     }
   * });
   *
   * for await (const message of stream) {
   *     switch (message.type) {
   *         case 'taskCreated':
   *             console.log('Task created:', message.task.taskId);
   *             break;
   *         case 'taskStatus':
   *             console.log('Task status:', message.task.status);
   *             break;
   *         case 'result':
   *             console.log('Final result:', message.result);
   *             break;
   *         case 'error':
   *             console.error('Error:', message.error);
   *             break;
   *     }
   * }
   * ```
   *
   * @param params - The sampling request parameters
   * @param options - Optional request options (timeout, signal, task creation params, onprogress, etc.)
   * @returns AsyncGenerator that yields ResponseMessage objects
   *
   * @experimental
   */
  createMessageStream(params, options) {
    const clientCapabilities = this._server.getClientCapabilities();
    if ((params.tools || params.toolChoice) && !clientCapabilities?.sampling?.tools) {
      throw new Error("Client does not support sampling tools capability.");
    }
    if (params.messages.length > 0) {
      const lastMessage = params.messages[params.messages.length - 1];
      const lastContent = Array.isArray(lastMessage.content) ? lastMessage.content : [lastMessage.content];
      const hasToolResults = lastContent.some((c) => c.type === "tool_result");
      const previousMessage = params.messages.length > 1 ? params.messages[params.messages.length - 2] : void 0;
      const previousContent = previousMessage ? Array.isArray(previousMessage.content) ? previousMessage.content : [previousMessage.content] : [];
      const hasPreviousToolUse = previousContent.some((c) => c.type === "tool_use");
      if (hasToolResults) {
        if (lastContent.some((c) => c.type !== "tool_result")) {
          throw new Error("The last message must contain only tool_result content if any is present");
        }
        if (!hasPreviousToolUse) {
          throw new Error("tool_result blocks are not matching any tool_use from the previous message");
        }
      }
      if (hasPreviousToolUse) {
        const toolUseIds = new Set(previousContent.filter((c) => c.type === "tool_use").map((c) => c.id));
        const toolResultIds = new Set(lastContent.filter((c) => c.type === "tool_result").map((c) => c.toolUseId));
        if (toolUseIds.size !== toolResultIds.size || ![...toolUseIds].every((id) => toolResultIds.has(id))) {
          throw new Error("ids of tool_result blocks and tool_use blocks from previous message do not match");
        }
      }
    }
    return this.requestStream({
      method: "sampling/createMessage",
      params
    }, CreateMessageResultSchema, options);
  }
  /**
   * Sends an elicitation request and returns an AsyncGenerator that yields response messages.
   * The generator is guaranteed to end with either a 'result' or 'error' message.
   *
   * For task-augmented requests (especially URL-based elicitation), yields 'taskCreated'
   * and 'taskStatus' messages before the final result.
   *
   * @example
   * ```typescript
   * const stream = server.experimental.tasks.elicitInputStream({
   *     mode: 'url',
   *     message: 'Please authenticate',
   *     elicitationId: 'auth-123',
   *     url: 'https://example.com/auth'
   * }, {
   *     task: { ttl: 300000 } // Task-augmented for long-running auth flow
   * });
   *
   * for await (const message of stream) {
   *     switch (message.type) {
   *         case 'taskCreated':
   *             console.log('Task created:', message.task.taskId);
   *             break;
   *         case 'taskStatus':
   *             console.log('Task status:', message.task.status);
   *             break;
   *         case 'result':
   *             console.log('User action:', message.result.action);
   *             break;
   *         case 'error':
   *             console.error('Error:', message.error);
   *             break;
   *     }
   * }
   * ```
   *
   * @param params - The elicitation request parameters
   * @param options - Optional request options (timeout, signal, task creation params, etc.)
   * @returns AsyncGenerator that yields ResponseMessage objects
   *
   * @experimental
   */
  elicitInputStream(params, options) {
    const clientCapabilities = this._server.getClientCapabilities();
    const mode = params.mode ?? "form";
    switch (mode) {
      case "url": {
        if (!clientCapabilities?.elicitation?.url) {
          throw new Error("Client does not support url elicitation.");
        }
        break;
      }
      case "form": {
        if (!clientCapabilities?.elicitation?.form) {
          throw new Error("Client does not support form elicitation.");
        }
        break;
      }
    }
    const normalizedParams = mode === "form" && params.mode === void 0 ? { ...params, mode: "form" } : params;
    return this.requestStream({
      method: "elicitation/create",
      params: normalizedParams
    }, ElicitResultSchema, options);
  }
  /**
   * Gets the current status of a task.
   *
   * @param taskId - The task identifier
   * @param options - Optional request options
   * @returns The task status
   *
   * @experimental
   */
  async getTask(taskId, options) {
    return this._server.getTask({ taskId }, options);
  }
  /**
   * Retrieves the result of a completed task.
   *
   * @param taskId - The task identifier
   * @param resultSchema - Zod schema for validating the result
   * @param options - Optional request options
   * @returns The task result
   *
   * @experimental
   */
  async getTaskResult(taskId, resultSchema, options) {
    return this._server.getTaskResult({ taskId }, resultSchema, options);
  }
  /**
   * Lists tasks with optional pagination.
   *
   * @param cursor - Optional pagination cursor
   * @param options - Optional request options
   * @returns List of tasks with optional next cursor
   *
   * @experimental
   */
  async listTasks(cursor, options) {
    return this._server.listTasks(cursor ? { cursor } : void 0, options);
  }
  /**
   * Cancels a running task.
   *
   * @param taskId - The task identifier
   * @param options - Optional request options
   *
   * @experimental
   */
  async cancelTask(taskId, options) {
    return this._server.cancelTask({ taskId }, options);
  }
};

// node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@3.25.76/node_modules/@modelcontextprotocol/sdk/dist/esm/experimental/tasks/helpers.js
function assertToolsCallTaskCapability(requests, method, entityName) {
  if (!requests) {
    throw new Error(`${entityName} does not support task creation (required for ${method})`);
  }
  switch (method) {
    case "tools/call":
      if (!requests.tools?.call) {
        throw new Error(`${entityName} does not support task creation for tools/call (required for ${method})`);
      }
      break;
    default:
      break;
  }
}
function assertClientRequestTaskCapability(requests, method, entityName) {
  if (!requests) {
    throw new Error(`${entityName} does not support task creation (required for ${method})`);
  }
  switch (method) {
    case "sampling/createMessage":
      if (!requests.sampling?.createMessage) {
        throw new Error(`${entityName} does not support task creation for sampling/createMessage (required for ${method})`);
      }
      break;
    case "elicitation/create":
      if (!requests.elicitation?.create) {
        throw new Error(`${entityName} does not support task creation for elicitation/create (required for ${method})`);
      }
      break;
    default:
      break;
  }
}

// node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@3.25.76/node_modules/@modelcontextprotocol/sdk/dist/esm/server/index.js
var Server = class extends Protocol {
  /**
   * Initializes this server with the given name and version information.
   */
  constructor(_serverInfo, options) {
    super(options);
    this._serverInfo = _serverInfo;
    this._loggingLevels = /* @__PURE__ */ new Map();
    this.LOG_LEVEL_SEVERITY = new Map(LoggingLevelSchema.options.map((level, index) => [level, index]));
    this.isMessageIgnored = (level, sessionId) => {
      const currentLevel = this._loggingLevels.get(sessionId);
      return currentLevel ? this.LOG_LEVEL_SEVERITY.get(level) < this.LOG_LEVEL_SEVERITY.get(currentLevel) : false;
    };
    this._capabilities = options?.capabilities ?? {};
    this._instructions = options?.instructions;
    this._jsonSchemaValidator = options?.jsonSchemaValidator ?? new AjvJsonSchemaValidator();
    this.setRequestHandler(InitializeRequestSchema, (request) => this._oninitialize(request));
    this.setNotificationHandler(InitializedNotificationSchema, () => this.oninitialized?.());
    if (this._capabilities.logging) {
      this.setRequestHandler(SetLevelRequestSchema, async (request, extra) => {
        const transportSessionId = extra.sessionId || extra.requestInfo?.headers["mcp-session-id"] || void 0;
        const { level } = request.params;
        const parseResult = LoggingLevelSchema.safeParse(level);
        if (parseResult.success) {
          this._loggingLevels.set(transportSessionId, parseResult.data);
        }
        return {};
      });
    }
  }
  /**
   * Access experimental features.
   *
   * WARNING: These APIs are experimental and may change without notice.
   *
   * @experimental
   */
  get experimental() {
    if (!this._experimental) {
      this._experimental = {
        tasks: new ExperimentalServerTasks(this)
      };
    }
    return this._experimental;
  }
  /**
   * Registers new capabilities. This can only be called before connecting to a transport.
   *
   * The new capabilities will be merged with any existing capabilities previously given (e.g., at initialization).
   */
  registerCapabilities(capabilities) {
    if (this.transport) {
      throw new Error("Cannot register capabilities after connecting to transport");
    }
    this._capabilities = mergeCapabilities(this._capabilities, capabilities);
  }
  /**
   * Override request handler registration to enforce server-side validation for tools/call.
   */
  setRequestHandler(requestSchema, handler) {
    const shape = getObjectShape(requestSchema);
    const methodSchema = shape?.method;
    if (!methodSchema) {
      throw new Error("Schema is missing a method literal");
    }
    const methodValue = getLiteralValue(methodSchema);
    if (typeof methodValue !== "string") {
      throw new Error("Schema method literal must be a string");
    }
    const method = methodValue;
    if (method === "tools/call") {
      const wrappedHandler = async (request, extra) => {
        const validatedRequest = safeParse2(CallToolRequestSchema, request);
        if (!validatedRequest.success) {
          const errorMessage = validatedRequest.error instanceof Error ? validatedRequest.error.message : String(validatedRequest.error);
          throw new McpError(ErrorCode.InvalidParams, `Invalid tools/call request: ${errorMessage}`);
        }
        const { params } = validatedRequest.data;
        const result = await Promise.resolve(handler(request, extra));
        if (params.task) {
          const taskValidationResult = safeParse2(CreateTaskResultSchema, result);
          if (!taskValidationResult.success) {
            const errorMessage = taskValidationResult.error instanceof Error ? taskValidationResult.error.message : String(taskValidationResult.error);
            throw new McpError(ErrorCode.InvalidParams, `Invalid task creation result: ${errorMessage}`);
          }
          return taskValidationResult.data;
        }
        const validationResult = safeParse2(CallToolResultSchema, result);
        if (!validationResult.success) {
          const errorMessage = validationResult.error instanceof Error ? validationResult.error.message : String(validationResult.error);
          throw new McpError(ErrorCode.InvalidParams, `Invalid tools/call result: ${errorMessage}`);
        }
        return validationResult.data;
      };
      return super.setRequestHandler(requestSchema, wrappedHandler);
    }
    return super.setRequestHandler(requestSchema, handler);
  }
  assertCapabilityForMethod(method) {
    switch (method) {
      case "sampling/createMessage":
        if (!this._clientCapabilities?.sampling) {
          throw new Error(`Client does not support sampling (required for ${method})`);
        }
        break;
      case "elicitation/create":
        if (!this._clientCapabilities?.elicitation) {
          throw new Error(`Client does not support elicitation (required for ${method})`);
        }
        break;
      case "roots/list":
        if (!this._clientCapabilities?.roots) {
          throw new Error(`Client does not support listing roots (required for ${method})`);
        }
        break;
      case "ping":
        break;
    }
  }
  assertNotificationCapability(method) {
    switch (method) {
      case "notifications/message":
        if (!this._capabilities.logging) {
          throw new Error(`Server does not support logging (required for ${method})`);
        }
        break;
      case "notifications/resources/updated":
      case "notifications/resources/list_changed":
        if (!this._capabilities.resources) {
          throw new Error(`Server does not support notifying about resources (required for ${method})`);
        }
        break;
      case "notifications/tools/list_changed":
        if (!this._capabilities.tools) {
          throw new Error(`Server does not support notifying of tool list changes (required for ${method})`);
        }
        break;
      case "notifications/prompts/list_changed":
        if (!this._capabilities.prompts) {
          throw new Error(`Server does not support notifying of prompt list changes (required for ${method})`);
        }
        break;
      case "notifications/elicitation/complete":
        if (!this._clientCapabilities?.elicitation?.url) {
          throw new Error(`Client does not support URL elicitation (required for ${method})`);
        }
        break;
      case "notifications/cancelled":
        break;
      case "notifications/progress":
        break;
    }
  }
  assertRequestHandlerCapability(method) {
    if (!this._capabilities) {
      return;
    }
    switch (method) {
      case "completion/complete":
        if (!this._capabilities.completions) {
          throw new Error(`Server does not support completions (required for ${method})`);
        }
        break;
      case "logging/setLevel":
        if (!this._capabilities.logging) {
          throw new Error(`Server does not support logging (required for ${method})`);
        }
        break;
      case "prompts/get":
      case "prompts/list":
        if (!this._capabilities.prompts) {
          throw new Error(`Server does not support prompts (required for ${method})`);
        }
        break;
      case "resources/list":
      case "resources/templates/list":
      case "resources/read":
        if (!this._capabilities.resources) {
          throw new Error(`Server does not support resources (required for ${method})`);
        }
        break;
      case "tools/call":
      case "tools/list":
        if (!this._capabilities.tools) {
          throw new Error(`Server does not support tools (required for ${method})`);
        }
        break;
      case "tasks/get":
      case "tasks/list":
      case "tasks/result":
      case "tasks/cancel":
        if (!this._capabilities.tasks) {
          throw new Error(`Server does not support tasks capability (required for ${method})`);
        }
        break;
      case "ping":
      case "initialize":
        break;
    }
  }
  assertTaskCapability(method) {
    assertClientRequestTaskCapability(this._clientCapabilities?.tasks?.requests, method, "Client");
  }
  assertTaskHandlerCapability(method) {
    if (!this._capabilities) {
      return;
    }
    assertToolsCallTaskCapability(this._capabilities.tasks?.requests, method, "Server");
  }
  async _oninitialize(request) {
    const requestedVersion = request.params.protocolVersion;
    this._clientCapabilities = request.params.capabilities;
    this._clientVersion = request.params.clientInfo;
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion) ? requestedVersion : LATEST_PROTOCOL_VERSION;
    return {
      protocolVersion,
      capabilities: this.getCapabilities(),
      serverInfo: this._serverInfo,
      ...this._instructions && { instructions: this._instructions }
    };
  }
  /**
   * After initialization has completed, this will be populated with the client's reported capabilities.
   */
  getClientCapabilities() {
    return this._clientCapabilities;
  }
  /**
   * After initialization has completed, this will be populated with information about the client's name and version.
   */
  getClientVersion() {
    return this._clientVersion;
  }
  getCapabilities() {
    return this._capabilities;
  }
  async ping() {
    return this.request({ method: "ping" }, EmptyResultSchema);
  }
  // Implementation
  async createMessage(params, options) {
    if (params.tools || params.toolChoice) {
      if (!this._clientCapabilities?.sampling?.tools) {
        throw new Error("Client does not support sampling tools capability.");
      }
    }
    if (params.messages.length > 0) {
      const lastMessage = params.messages[params.messages.length - 1];
      const lastContent = Array.isArray(lastMessage.content) ? lastMessage.content : [lastMessage.content];
      const hasToolResults = lastContent.some((c) => c.type === "tool_result");
      const previousMessage = params.messages.length > 1 ? params.messages[params.messages.length - 2] : void 0;
      const previousContent = previousMessage ? Array.isArray(previousMessage.content) ? previousMessage.content : [previousMessage.content] : [];
      const hasPreviousToolUse = previousContent.some((c) => c.type === "tool_use");
      if (hasToolResults) {
        if (lastContent.some((c) => c.type !== "tool_result")) {
          throw new Error("The last message must contain only tool_result content if any is present");
        }
        if (!hasPreviousToolUse) {
          throw new Error("tool_result blocks are not matching any tool_use from the previous message");
        }
      }
      if (hasPreviousToolUse) {
        const toolUseIds = new Set(previousContent.filter((c) => c.type === "tool_use").map((c) => c.id));
        const toolResultIds = new Set(lastContent.filter((c) => c.type === "tool_result").map((c) => c.toolUseId));
        if (toolUseIds.size !== toolResultIds.size || ![...toolUseIds].every((id) => toolResultIds.has(id))) {
          throw new Error("ids of tool_result blocks and tool_use blocks from previous message do not match");
        }
      }
    }
    if (params.tools) {
      return this.request({ method: "sampling/createMessage", params }, CreateMessageResultWithToolsSchema, options);
    }
    return this.request({ method: "sampling/createMessage", params }, CreateMessageResultSchema, options);
  }
  /**
   * Creates an elicitation request for the given parameters.
   * For backwards compatibility, `mode` may be omitted for form requests and will default to `'form'`.
   * @param params The parameters for the elicitation request.
   * @param options Optional request options.
   * @returns The result of the elicitation request.
   */
  async elicitInput(params, options) {
    const mode = params.mode ?? "form";
    switch (mode) {
      case "url": {
        if (!this._clientCapabilities?.elicitation?.url) {
          throw new Error("Client does not support url elicitation.");
        }
        const urlParams = params;
        return this.request({ method: "elicitation/create", params: urlParams }, ElicitResultSchema, options);
      }
      case "form": {
        if (!this._clientCapabilities?.elicitation?.form) {
          throw new Error("Client does not support form elicitation.");
        }
        const formParams = params.mode === "form" ? params : { ...params, mode: "form" };
        const result = await this.request({ method: "elicitation/create", params: formParams }, ElicitResultSchema, options);
        if (result.action === "accept" && result.content && formParams.requestedSchema) {
          try {
            const validator = this._jsonSchemaValidator.getValidator(formParams.requestedSchema);
            const validationResult = validator(result.content);
            if (!validationResult.valid) {
              throw new McpError(ErrorCode.InvalidParams, `Elicitation response content does not match requested schema: ${validationResult.errorMessage}`);
            }
          } catch (error2) {
            if (error2 instanceof McpError) {
              throw error2;
            }
            throw new McpError(ErrorCode.InternalError, `Error validating elicitation response: ${error2 instanceof Error ? error2.message : String(error2)}`);
          }
        }
        return result;
      }
    }
  }
  /**
   * Creates a reusable callback that, when invoked, will send a `notifications/elicitation/complete`
   * notification for the specified elicitation ID.
   *
   * @param elicitationId The ID of the elicitation to mark as complete.
   * @param options Optional notification options. Useful when the completion notification should be related to a prior request.
   * @returns A function that emits the completion notification when awaited.
   */
  createElicitationCompletionNotifier(elicitationId, options) {
    if (!this._clientCapabilities?.elicitation?.url) {
      throw new Error("Client does not support URL elicitation (required for notifications/elicitation/complete)");
    }
    return () => this.notification({
      method: "notifications/elicitation/complete",
      params: {
        elicitationId
      }
    }, options);
  }
  async listRoots(params, options) {
    return this.request({ method: "roots/list", params }, ListRootsResultSchema, options);
  }
  /**
   * Sends a logging message to the client, if connected.
   * Note: You only need to send the parameters object, not the entire JSON RPC message
   * @see LoggingMessageNotification
   * @param params
   * @param sessionId optional for stateless and backward compatibility
   */
  async sendLoggingMessage(params, sessionId) {
    if (this._capabilities.logging) {
      if (!this.isMessageIgnored(params.level, sessionId)) {
        return this.notification({ method: "notifications/message", params });
      }
    }
  }
  async sendResourceUpdated(params) {
    return this.notification({
      method: "notifications/resources/updated",
      params
    });
  }
  async sendResourceListChanged() {
    return this.notification({
      method: "notifications/resources/list_changed"
    });
  }
  async sendToolListChanged() {
    return this.notification({ method: "notifications/tools/list_changed" });
  }
  async sendPromptListChanged() {
    return this.notification({ method: "notifications/prompts/list_changed" });
  }
};

// node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@3.25.76/node_modules/@modelcontextprotocol/sdk/dist/esm/server/completable.js
var COMPLETABLE_SYMBOL = /* @__PURE__ */ Symbol.for("mcp.completable");
function isCompletable(schema) {
  return !!schema && typeof schema === "object" && COMPLETABLE_SYMBOL in schema;
}
function getCompleter(schema) {
  const meta = schema[COMPLETABLE_SYMBOL];
  return meta?.complete;
}
var McpZodTypeKind;
(function(McpZodTypeKind2) {
  McpZodTypeKind2["Completable"] = "McpCompletable";
})(McpZodTypeKind || (McpZodTypeKind = {}));

// node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@3.25.76/node_modules/@modelcontextprotocol/sdk/dist/esm/shared/toolNameValidation.js
var TOOL_NAME_REGEX = /^[A-Za-z0-9._-]{1,128}$/;
function validateToolName(name) {
  const warnings = [];
  if (name.length === 0) {
    return {
      isValid: false,
      warnings: ["Tool name cannot be empty"]
    };
  }
  if (name.length > 128) {
    return {
      isValid: false,
      warnings: [`Tool name exceeds maximum length of 128 characters (current: ${name.length})`]
    };
  }
  if (name.includes(" ")) {
    warnings.push("Tool name contains spaces, which may cause parsing issues");
  }
  if (name.includes(",")) {
    warnings.push("Tool name contains commas, which may cause parsing issues");
  }
  if (name.startsWith("-") || name.endsWith("-")) {
    warnings.push("Tool name starts or ends with a dash, which may cause parsing issues in some contexts");
  }
  if (name.startsWith(".") || name.endsWith(".")) {
    warnings.push("Tool name starts or ends with a dot, which may cause parsing issues in some contexts");
  }
  if (!TOOL_NAME_REGEX.test(name)) {
    const invalidChars = name.split("").filter((char) => !/[A-Za-z0-9._-]/.test(char)).filter((char, index, arr) => arr.indexOf(char) === index);
    warnings.push(`Tool name contains invalid characters: ${invalidChars.map((c) => `"${c}"`).join(", ")}`, "Allowed characters are: A-Z, a-z, 0-9, underscore (_), dash (-), and dot (.)");
    return {
      isValid: false,
      warnings
    };
  }
  return {
    isValid: true,
    warnings
  };
}
function issueToolNameWarning(name, warnings) {
  if (warnings.length > 0) {
    console.warn(`Tool name validation warning for "${name}":`);
    for (const warning of warnings) {
      console.warn(`  - ${warning}`);
    }
    console.warn("Tool registration will proceed, but this may cause compatibility issues.");
    console.warn("Consider updating the tool name to conform to the MCP tool naming standard.");
    console.warn("See SEP: Specify Format for Tool Names (https://github.com/modelcontextprotocol/modelcontextprotocol/issues/986) for more details.");
  }
}
function validateAndWarnToolName(name) {
  const result = validateToolName(name);
  issueToolNameWarning(name, result.warnings);
  return result.isValid;
}

// node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@3.25.76/node_modules/@modelcontextprotocol/sdk/dist/esm/experimental/tasks/mcp-server.js
var ExperimentalMcpServerTasks = class {
  constructor(_mcpServer) {
    this._mcpServer = _mcpServer;
  }
  registerToolTask(name, config2, handler) {
    const execution = { taskSupport: "required", ...config2.execution };
    if (execution.taskSupport === "forbidden") {
      throw new Error(`Cannot register task-based tool '${name}' with taskSupport 'forbidden'. Use registerTool() instead.`);
    }
    const mcpServerInternal = this._mcpServer;
    return mcpServerInternal._createRegisteredTool(name, config2.title, config2.description, config2.inputSchema, config2.outputSchema, config2.annotations, execution, config2._meta, handler);
  }
};

// node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@3.25.76/node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.js
function toolInputElementCount(value, max) {
  let count = 0;
  const stack = [value];
  while (stack.length > 0) {
    const node = stack.pop();
    if (node === null || typeof node !== "object")
      continue;
    if (Array.isArray(node)) {
      for (const child of node) {
        if (++count > max)
          return count;
        if (child !== null && typeof child === "object")
          stack.push(child);
      }
    } else {
      for (const key in node) {
        if (!Object.prototype.hasOwnProperty.call(node, key))
          continue;
        if (++count > max)
          return count;
        const child = node[key];
        if (child !== null && typeof child === "object")
          stack.push(child);
      }
    }
  }
  return count;
}
function resolveMaxToolInputElements(value) {
  if (value === void 0 || value === Infinity)
    return void 0;
  if (typeof value !== "number" || Number.isNaN(value) || value < 1) {
    throw new RangeError(`maxToolInputElements must be a number of at least 1, or Infinity, got ${String(value)}`);
  }
  return value;
}
var McpServer = class {
  constructor(serverInfo, options) {
    this._registeredResources = {};
    this._registeredResourceTemplates = {};
    this._registeredTools = {};
    this._registeredPrompts = {};
    this._toolHandlersInitialized = false;
    this._completionHandlerInitialized = false;
    this._resourceHandlersInitialized = false;
    this._promptHandlersInitialized = false;
    this.server = new Server(serverInfo, options);
    this._maxToolInputElements = resolveMaxToolInputElements(options?.maxToolInputElements);
    if (options?.capabilities?.tools) {
      this.setToolRequestHandlers();
    }
    if (options?.capabilities?.resources) {
      this.setResourceRequestHandlers();
    }
    if (options?.capabilities?.prompts) {
      this.setPromptRequestHandlers();
    }
  }
  /**
   * Access experimental features.
   *
   * WARNING: These APIs are experimental and may change without notice.
   *
   * @experimental
   */
  get experimental() {
    if (!this._experimental) {
      this._experimental = {
        tasks: new ExperimentalMcpServerTasks(this)
      };
    }
    return this._experimental;
  }
  /**
   * Attaches to the given transport, starts it, and starts listening for messages.
   *
   * The `server` object assumes ownership of the Transport, replacing any callbacks that have already been set, and expects that it is the only user of the Transport instance going forward.
   */
  async connect(transport) {
    return await this.server.connect(transport);
  }
  /**
   * Closes the connection.
   */
  async close() {
    await this.server.close();
  }
  setToolRequestHandlers() {
    if (this._toolHandlersInitialized) {
      return;
    }
    this.server.assertCanSetRequestHandler(getMethodValue(ListToolsRequestSchema));
    this.server.assertCanSetRequestHandler(getMethodValue(CallToolRequestSchema));
    this.server.registerCapabilities({
      tools: {
        listChanged: true
      }
    });
    this.server.setRequestHandler(ListToolsRequestSchema, () => ({
      tools: Object.entries(this._registeredTools).filter(([, tool]) => tool.enabled).map(([name, tool]) => {
        const toolDefinition = {
          name,
          title: tool.title,
          description: tool.description,
          inputSchema: (() => {
            const obj = normalizeObjectSchema(tool.inputSchema);
            return obj ? toJsonSchemaCompat(obj, {
              strictUnions: true,
              pipeStrategy: "input"
            }) : EMPTY_OBJECT_JSON_SCHEMA;
          })(),
          annotations: tool.annotations,
          execution: tool.execution,
          _meta: tool._meta
        };
        if (tool.outputSchema) {
          const obj = normalizeObjectSchema(tool.outputSchema);
          if (obj) {
            toolDefinition.outputSchema = toJsonSchemaCompat(obj, {
              strictUnions: true,
              pipeStrategy: "output"
            });
          }
        }
        return toolDefinition;
      })
    }));
    this.server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
      try {
        const tool = this._registeredTools[request.params.name];
        if (!tool) {
          throw new McpError(ErrorCode.InvalidParams, `Tool ${request.params.name} not found`);
        }
        if (!tool.enabled) {
          throw new McpError(ErrorCode.InvalidParams, `Tool ${request.params.name} disabled`);
        }
        const isTaskRequest = !!request.params.task;
        const taskSupport = tool.execution?.taskSupport;
        const isTaskHandler = "createTask" in tool.handler;
        if ((taskSupport === "required" || taskSupport === "optional") && !isTaskHandler) {
          throw new McpError(ErrorCode.InternalError, `Tool ${request.params.name} has taskSupport '${taskSupport}' but was not registered with registerToolTask`);
        }
        if (taskSupport === "required" && !isTaskRequest) {
          throw new McpError(ErrorCode.MethodNotFound, `Tool ${request.params.name} requires task augmentation (taskSupport: 'required')`);
        }
        if (taskSupport === "optional" && !isTaskRequest && isTaskHandler) {
          return await this.handleAutomaticTaskPolling(tool, request, extra);
        }
        const args = await this.validateToolInput(tool, request.params.arguments, request.params.name);
        const result = await this.executeToolHandler(tool, args, extra);
        if (isTaskRequest) {
          return result;
        }
        await this.validateToolOutput(tool, result, request.params.name);
        return result;
      } catch (error2) {
        if (error2 instanceof McpError) {
          if (error2.code === ErrorCode.UrlElicitationRequired) {
            throw error2;
          }
        }
        return this.createToolError(error2 instanceof Error ? error2.message : String(error2));
      }
    });
    this._toolHandlersInitialized = true;
  }
  /**
   * Creates a tool error result.
   *
   * @param errorMessage - The error message.
   * @returns The tool error result.
   */
  createToolError(errorMessage) {
    return {
      content: [
        {
          type: "text",
          text: errorMessage
        }
      ],
      isError: true
    };
  }
  /**
   * Validates tool input arguments against the tool's input schema.
   */
  async validateToolInput(tool, args, toolName) {
    if (this._maxToolInputElements !== void 0 && toolInputElementCount(args, this._maxToolInputElements) > this._maxToolInputElements) {
      throw new McpError(ErrorCode.InvalidParams, `Invalid arguments for tool ${toolName}: arguments contain more than the maximum of ${this._maxToolInputElements} elements`);
    }
    if (!tool.inputSchema) {
      return void 0;
    }
    const inputObj = normalizeObjectSchema(tool.inputSchema);
    const schemaToParse = inputObj ?? tool.inputSchema;
    const parseResult = await safeParseAsync2(schemaToParse, args ?? {});
    if (!parseResult.success) {
      const error2 = "error" in parseResult ? parseResult.error : "Unknown error";
      const errorMessage = getParseErrorMessage(error2);
      throw new McpError(ErrorCode.InvalidParams, `Input validation error: Invalid arguments for tool ${toolName}: ${errorMessage}`);
    }
    return parseResult.data;
  }
  /**
   * Validates tool output against the tool's output schema.
   */
  async validateToolOutput(tool, result, toolName) {
    if (!tool.outputSchema) {
      return;
    }
    if (!("content" in result)) {
      return;
    }
    if (result.isError) {
      return;
    }
    if (!result.structuredContent) {
      throw new McpError(ErrorCode.InvalidParams, `Output validation error: Tool ${toolName} has an output schema but no structured content was provided`);
    }
    const outputObj = normalizeObjectSchema(tool.outputSchema);
    const parseResult = await safeParseAsync2(outputObj, result.structuredContent);
    if (!parseResult.success) {
      const error2 = "error" in parseResult ? parseResult.error : "Unknown error";
      const errorMessage = getParseErrorMessage(error2);
      throw new McpError(ErrorCode.InvalidParams, `Output validation error: Invalid structured content for tool ${toolName}: ${errorMessage}`);
    }
  }
  /**
   * Executes a tool handler (either regular or task-based).
   */
  async executeToolHandler(tool, args, extra) {
    const handler = tool.handler;
    const isTaskHandler = "createTask" in handler;
    if (isTaskHandler) {
      if (!extra.taskStore) {
        throw new Error("No task store provided.");
      }
      const taskExtra = { ...extra, taskStore: extra.taskStore };
      if (tool.inputSchema) {
        const typedHandler = handler;
        return await Promise.resolve(typedHandler.createTask(args, taskExtra));
      } else {
        const typedHandler = handler;
        return await Promise.resolve(typedHandler.createTask(taskExtra));
      }
    }
    if (tool.inputSchema) {
      const typedHandler = handler;
      return await Promise.resolve(typedHandler(args, extra));
    } else {
      const typedHandler = handler;
      return await Promise.resolve(typedHandler(extra));
    }
  }
  /**
   * Handles automatic task polling for tools with taskSupport 'optional'.
   */
  async handleAutomaticTaskPolling(tool, request, extra) {
    if (!extra.taskStore) {
      throw new Error("No task store provided for task-capable tool.");
    }
    const args = await this.validateToolInput(tool, request.params.arguments, request.params.name);
    const handler = tool.handler;
    const taskExtra = { ...extra, taskStore: extra.taskStore };
    const createTaskResult = args ? await Promise.resolve(handler.createTask(args, taskExtra)) : (
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await Promise.resolve(handler.createTask(taskExtra))
    );
    const taskId = createTaskResult.task.taskId;
    let task = createTaskResult.task;
    const pollInterval = task.pollInterval ?? 5e3;
    while (task.status !== "completed" && task.status !== "failed" && task.status !== "cancelled") {
      await new Promise((resolve5) => setTimeout(resolve5, pollInterval));
      const updatedTask = await extra.taskStore.getTask(taskId);
      if (!updatedTask) {
        throw new McpError(ErrorCode.InternalError, `Task ${taskId} not found during polling`);
      }
      task = updatedTask;
    }
    return await extra.taskStore.getTaskResult(taskId);
  }
  setCompletionRequestHandler() {
    if (this._completionHandlerInitialized) {
      return;
    }
    this.server.assertCanSetRequestHandler(getMethodValue(CompleteRequestSchema));
    this.server.registerCapabilities({
      completions: {}
    });
    this.server.setRequestHandler(CompleteRequestSchema, async (request) => {
      switch (request.params.ref.type) {
        case "ref/prompt":
          assertCompleteRequestPrompt(request);
          return this.handlePromptCompletion(request, request.params.ref);
        case "ref/resource":
          assertCompleteRequestResourceTemplate(request);
          return this.handleResourceCompletion(request, request.params.ref);
        default:
          throw new McpError(ErrorCode.InvalidParams, `Invalid completion reference: ${request.params.ref}`);
      }
    });
    this._completionHandlerInitialized = true;
  }
  async handlePromptCompletion(request, ref) {
    const prompt = this._registeredPrompts[ref.name];
    if (!prompt) {
      throw new McpError(ErrorCode.InvalidParams, `Prompt ${ref.name} not found`);
    }
    if (!prompt.enabled) {
      throw new McpError(ErrorCode.InvalidParams, `Prompt ${ref.name} disabled`);
    }
    if (!prompt.argsSchema) {
      return EMPTY_COMPLETION_RESULT;
    }
    const promptShape = getObjectShape(prompt.argsSchema);
    const field = promptShape?.[request.params.argument.name];
    if (!isCompletable(field)) {
      return EMPTY_COMPLETION_RESULT;
    }
    const completer = getCompleter(field);
    if (!completer) {
      return EMPTY_COMPLETION_RESULT;
    }
    const suggestions = await completer(request.params.argument.value, request.params.context);
    return createCompletionResult(suggestions);
  }
  async handleResourceCompletion(request, ref) {
    const template = Object.values(this._registeredResourceTemplates).find((t) => t.resourceTemplate.uriTemplate.toString() === ref.uri);
    if (!template) {
      if (this._registeredResources[ref.uri]) {
        return EMPTY_COMPLETION_RESULT;
      }
      throw new McpError(ErrorCode.InvalidParams, `Resource template ${request.params.ref.uri} not found`);
    }
    const completer = template.resourceTemplate.completeCallback(request.params.argument.name);
    if (!completer) {
      return EMPTY_COMPLETION_RESULT;
    }
    const suggestions = await completer(request.params.argument.value, request.params.context);
    return createCompletionResult(suggestions);
  }
  setResourceRequestHandlers() {
    if (this._resourceHandlersInitialized) {
      return;
    }
    this.server.assertCanSetRequestHandler(getMethodValue(ListResourcesRequestSchema));
    this.server.assertCanSetRequestHandler(getMethodValue(ListResourceTemplatesRequestSchema));
    this.server.assertCanSetRequestHandler(getMethodValue(ReadResourceRequestSchema));
    this.server.registerCapabilities({
      resources: {
        listChanged: true
      }
    });
    this.server.setRequestHandler(ListResourcesRequestSchema, async (request, extra) => {
      const resources = Object.entries(this._registeredResources).filter(([_, resource]) => resource.enabled).map(([uri, resource]) => ({
        uri,
        name: resource.name,
        ...resource.metadata
      }));
      const templateResources = [];
      for (const template of Object.values(this._registeredResourceTemplates)) {
        if (!template.resourceTemplate.listCallback) {
          continue;
        }
        const result = await template.resourceTemplate.listCallback(extra);
        for (const resource of result.resources) {
          templateResources.push({
            ...template.metadata,
            // the defined resource metadata should override the template metadata if present
            ...resource
          });
        }
      }
      return { resources: [...resources, ...templateResources] };
    });
    this.server.setRequestHandler(ListResourceTemplatesRequestSchema, async () => {
      const resourceTemplates = Object.entries(this._registeredResourceTemplates).map(([name, template]) => ({
        name,
        uriTemplate: template.resourceTemplate.uriTemplate.toString(),
        ...template.metadata
      }));
      return { resourceTemplates };
    });
    this.server.setRequestHandler(ReadResourceRequestSchema, async (request, extra) => {
      const uri = new URL(request.params.uri);
      const resource = this._registeredResources[uri.toString()];
      if (resource) {
        if (!resource.enabled) {
          throw new McpError(ErrorCode.InvalidParams, `Resource ${uri} disabled`);
        }
        return resource.readCallback(uri, extra);
      }
      for (const template of Object.values(this._registeredResourceTemplates)) {
        const variables = template.resourceTemplate.uriTemplate.match(uri.toString());
        if (variables) {
          return template.readCallback(uri, variables, extra);
        }
      }
      throw new McpError(ErrorCode.InvalidParams, `Resource ${uri} not found`);
    });
    this._resourceHandlersInitialized = true;
  }
  setPromptRequestHandlers() {
    if (this._promptHandlersInitialized) {
      return;
    }
    this.server.assertCanSetRequestHandler(getMethodValue(ListPromptsRequestSchema));
    this.server.assertCanSetRequestHandler(getMethodValue(GetPromptRequestSchema));
    this.server.registerCapabilities({
      prompts: {
        listChanged: true
      }
    });
    this.server.setRequestHandler(ListPromptsRequestSchema, () => ({
      prompts: Object.entries(this._registeredPrompts).filter(([, prompt]) => prompt.enabled).map(([name, prompt]) => {
        return {
          name,
          title: prompt.title,
          description: prompt.description,
          arguments: prompt.argsSchema ? promptArgumentsFromSchema(prompt.argsSchema) : void 0
        };
      })
    }));
    this.server.setRequestHandler(GetPromptRequestSchema, async (request, extra) => {
      const prompt = this._registeredPrompts[request.params.name];
      if (!prompt) {
        throw new McpError(ErrorCode.InvalidParams, `Prompt ${request.params.name} not found`);
      }
      if (!prompt.enabled) {
        throw new McpError(ErrorCode.InvalidParams, `Prompt ${request.params.name} disabled`);
      }
      if (prompt.argsSchema) {
        const argsObj = normalizeObjectSchema(prompt.argsSchema);
        const parseResult = await safeParseAsync2(argsObj, request.params.arguments ?? {});
        if (!parseResult.success) {
          const error2 = "error" in parseResult ? parseResult.error : "Unknown error";
          const errorMessage = getParseErrorMessage(error2);
          throw new McpError(ErrorCode.InvalidParams, `Invalid arguments for prompt ${request.params.name}: ${errorMessage}`);
        }
        const args = parseResult.data;
        const cb = prompt.callback;
        return await Promise.resolve(cb(args, extra));
      } else {
        const cb = prompt.callback;
        return await Promise.resolve(cb(extra));
      }
    });
    this._promptHandlersInitialized = true;
  }
  resource(name, uriOrTemplate, ...rest) {
    let metadata;
    if (typeof rest[0] === "object") {
      metadata = rest.shift();
    }
    const readCallback = rest[0];
    if (typeof uriOrTemplate === "string") {
      if (this._registeredResources[uriOrTemplate]) {
        throw new Error(`Resource ${uriOrTemplate} is already registered`);
      }
      const registeredResource = this._createRegisteredResource(name, void 0, uriOrTemplate, metadata, readCallback);
      this.setResourceRequestHandlers();
      this.sendResourceListChanged();
      return registeredResource;
    } else {
      if (this._registeredResourceTemplates[name]) {
        throw new Error(`Resource template ${name} is already registered`);
      }
      const registeredResourceTemplate = this._createRegisteredResourceTemplate(name, void 0, uriOrTemplate, metadata, readCallback);
      this.setResourceRequestHandlers();
      this.sendResourceListChanged();
      return registeredResourceTemplate;
    }
  }
  registerResource(name, uriOrTemplate, config2, readCallback) {
    if (typeof uriOrTemplate === "string") {
      if (this._registeredResources[uriOrTemplate]) {
        throw new Error(`Resource ${uriOrTemplate} is already registered`);
      }
      const registeredResource = this._createRegisteredResource(name, config2.title, uriOrTemplate, config2, readCallback);
      this.setResourceRequestHandlers();
      this.sendResourceListChanged();
      return registeredResource;
    } else {
      if (this._registeredResourceTemplates[name]) {
        throw new Error(`Resource template ${name} is already registered`);
      }
      const registeredResourceTemplate = this._createRegisteredResourceTemplate(name, config2.title, uriOrTemplate, config2, readCallback);
      this.setResourceRequestHandlers();
      this.sendResourceListChanged();
      return registeredResourceTemplate;
    }
  }
  _createRegisteredResource(name, title, uri, metadata, readCallback) {
    const registeredResource = {
      name,
      title,
      metadata,
      readCallback,
      enabled: true,
      disable: () => registeredResource.update({ enabled: false }),
      enable: () => registeredResource.update({ enabled: true }),
      remove: () => registeredResource.update({ uri: null }),
      update: (updates) => {
        if (typeof updates.uri !== "undefined" && updates.uri !== uri) {
          delete this._registeredResources[uri];
          if (updates.uri)
            this._registeredResources[updates.uri] = registeredResource;
        }
        if (typeof updates.name !== "undefined")
          registeredResource.name = updates.name;
        if (typeof updates.title !== "undefined")
          registeredResource.title = updates.title;
        if (typeof updates.metadata !== "undefined")
          registeredResource.metadata = updates.metadata;
        if (typeof updates.callback !== "undefined")
          registeredResource.readCallback = updates.callback;
        if (typeof updates.enabled !== "undefined")
          registeredResource.enabled = updates.enabled;
        this.sendResourceListChanged();
      }
    };
    this._registeredResources[uri] = registeredResource;
    return registeredResource;
  }
  _createRegisteredResourceTemplate(name, title, template, metadata, readCallback) {
    const registeredResourceTemplate = {
      resourceTemplate: template,
      title,
      metadata,
      readCallback,
      enabled: true,
      disable: () => registeredResourceTemplate.update({ enabled: false }),
      enable: () => registeredResourceTemplate.update({ enabled: true }),
      remove: () => registeredResourceTemplate.update({ name: null }),
      update: (updates) => {
        if (typeof updates.name !== "undefined" && updates.name !== name) {
          delete this._registeredResourceTemplates[name];
          if (updates.name)
            this._registeredResourceTemplates[updates.name] = registeredResourceTemplate;
        }
        if (typeof updates.title !== "undefined")
          registeredResourceTemplate.title = updates.title;
        if (typeof updates.template !== "undefined")
          registeredResourceTemplate.resourceTemplate = updates.template;
        if (typeof updates.metadata !== "undefined")
          registeredResourceTemplate.metadata = updates.metadata;
        if (typeof updates.callback !== "undefined")
          registeredResourceTemplate.readCallback = updates.callback;
        if (typeof updates.enabled !== "undefined")
          registeredResourceTemplate.enabled = updates.enabled;
        this.sendResourceListChanged();
      }
    };
    this._registeredResourceTemplates[name] = registeredResourceTemplate;
    const variableNames = template.uriTemplate.variableNames;
    const hasCompleter = Array.isArray(variableNames) && variableNames.some((v) => !!template.completeCallback(v));
    if (hasCompleter) {
      this.setCompletionRequestHandler();
    }
    return registeredResourceTemplate;
  }
  _createRegisteredPrompt(name, title, description, argsSchema, callback) {
    const registeredPrompt = {
      title,
      description,
      argsSchema: argsSchema === void 0 ? void 0 : objectFromShape(argsSchema),
      callback,
      enabled: true,
      disable: () => registeredPrompt.update({ enabled: false }),
      enable: () => registeredPrompt.update({ enabled: true }),
      remove: () => registeredPrompt.update({ name: null }),
      update: (updates) => {
        if (typeof updates.name !== "undefined" && updates.name !== name) {
          delete this._registeredPrompts[name];
          if (updates.name)
            this._registeredPrompts[updates.name] = registeredPrompt;
        }
        if (typeof updates.title !== "undefined")
          registeredPrompt.title = updates.title;
        if (typeof updates.description !== "undefined")
          registeredPrompt.description = updates.description;
        if (typeof updates.argsSchema !== "undefined")
          registeredPrompt.argsSchema = objectFromShape(updates.argsSchema);
        if (typeof updates.callback !== "undefined")
          registeredPrompt.callback = updates.callback;
        if (typeof updates.enabled !== "undefined")
          registeredPrompt.enabled = updates.enabled;
        this.sendPromptListChanged();
      }
    };
    this._registeredPrompts[name] = registeredPrompt;
    if (argsSchema) {
      const hasCompletable = Object.values(argsSchema).some((field) => {
        const inner = field instanceof ZodOptional ? field._def?.innerType : field;
        return isCompletable(inner);
      });
      if (hasCompletable) {
        this.setCompletionRequestHandler();
      }
    }
    return registeredPrompt;
  }
  _createRegisteredTool(name, title, description, inputSchema, outputSchema, annotations, execution, _meta, handler) {
    validateAndWarnToolName(name);
    const registeredTool = {
      title,
      description,
      inputSchema: getZodSchemaObject(inputSchema),
      outputSchema: getZodSchemaObject(outputSchema),
      annotations,
      execution,
      _meta,
      handler,
      enabled: true,
      disable: () => registeredTool.update({ enabled: false }),
      enable: () => registeredTool.update({ enabled: true }),
      remove: () => registeredTool.update({ name: null }),
      update: (updates) => {
        if (typeof updates.name !== "undefined" && updates.name !== name) {
          if (typeof updates.name === "string") {
            validateAndWarnToolName(updates.name);
          }
          delete this._registeredTools[name];
          if (updates.name)
            this._registeredTools[updates.name] = registeredTool;
        }
        if (typeof updates.title !== "undefined")
          registeredTool.title = updates.title;
        if (typeof updates.description !== "undefined")
          registeredTool.description = updates.description;
        if (typeof updates.paramsSchema !== "undefined")
          registeredTool.inputSchema = objectFromShape(updates.paramsSchema);
        if (typeof updates.outputSchema !== "undefined")
          registeredTool.outputSchema = objectFromShape(updates.outputSchema);
        if (typeof updates.callback !== "undefined")
          registeredTool.handler = updates.callback;
        if (typeof updates.annotations !== "undefined")
          registeredTool.annotations = updates.annotations;
        if (typeof updates._meta !== "undefined")
          registeredTool._meta = updates._meta;
        if (typeof updates.enabled !== "undefined")
          registeredTool.enabled = updates.enabled;
        this.sendToolListChanged();
      }
    };
    this._registeredTools[name] = registeredTool;
    this.setToolRequestHandlers();
    this.sendToolListChanged();
    return registeredTool;
  }
  /**
   * tool() implementation. Parses arguments passed to overrides defined above.
   */
  tool(name, ...rest) {
    if (this._registeredTools[name]) {
      throw new Error(`Tool ${name} is already registered`);
    }
    let description;
    let inputSchema;
    let outputSchema;
    let annotations;
    if (typeof rest[0] === "string") {
      description = rest.shift();
    }
    if (rest.length > 1) {
      const firstArg = rest[0];
      if (isZodRawShapeCompat(firstArg)) {
        inputSchema = rest.shift();
        if (rest.length > 1 && typeof rest[0] === "object" && rest[0] !== null && !isZodRawShapeCompat(rest[0])) {
          annotations = rest.shift();
        }
      } else if (typeof firstArg === "object" && firstArg !== null) {
        if (Object.values(firstArg).some((v) => typeof v === "object" && v !== null)) {
          throw new Error(`Tool ${name} expected a Zod schema or ToolAnnotations, but received an unrecognized object`);
        }
        annotations = rest.shift();
      }
    }
    const callback = rest[0];
    return this._createRegisteredTool(name, void 0, description, inputSchema, outputSchema, annotations, { taskSupport: "forbidden" }, void 0, callback);
  }
  /**
   * Registers a tool with a config object and callback.
   */
  registerTool(name, config2, cb) {
    if (this._registeredTools[name]) {
      throw new Error(`Tool ${name} is already registered`);
    }
    const { title, description, inputSchema, outputSchema, annotations, _meta } = config2;
    return this._createRegisteredTool(name, title, description, inputSchema, outputSchema, annotations, { taskSupport: "forbidden" }, _meta, cb);
  }
  prompt(name, ...rest) {
    if (this._registeredPrompts[name]) {
      throw new Error(`Prompt ${name} is already registered`);
    }
    let description;
    if (typeof rest[0] === "string") {
      description = rest.shift();
    }
    let argsSchema;
    if (rest.length > 1) {
      argsSchema = rest.shift();
    }
    const cb = rest[0];
    const registeredPrompt = this._createRegisteredPrompt(name, void 0, description, argsSchema, cb);
    this.setPromptRequestHandlers();
    this.sendPromptListChanged();
    return registeredPrompt;
  }
  /**
   * Registers a prompt with a config object and callback.
   */
  registerPrompt(name, config2, cb) {
    if (this._registeredPrompts[name]) {
      throw new Error(`Prompt ${name} is already registered`);
    }
    const { title, description, argsSchema } = config2;
    const registeredPrompt = this._createRegisteredPrompt(name, title, description, argsSchema, cb);
    this.setPromptRequestHandlers();
    this.sendPromptListChanged();
    return registeredPrompt;
  }
  /**
   * Checks if the server is connected to a transport.
   * @returns True if the server is connected
   */
  isConnected() {
    return this.server.transport !== void 0;
  }
  /**
   * Sends a logging message to the client, if connected.
   * Note: You only need to send the parameters object, not the entire JSON RPC message
   * @see LoggingMessageNotification
   * @param params
   * @param sessionId optional for stateless and backward compatibility
   */
  async sendLoggingMessage(params, sessionId) {
    return this.server.sendLoggingMessage(params, sessionId);
  }
  /**
   * Sends a resource list changed event to the client, if connected.
   */
  sendResourceListChanged() {
    if (this.isConnected()) {
      this.server.sendResourceListChanged();
    }
  }
  /**
   * Sends a tool list changed event to the client, if connected.
   */
  sendToolListChanged() {
    if (this.isConnected()) {
      this.server.sendToolListChanged();
    }
  }
  /**
   * Sends a prompt list changed event to the client, if connected.
   */
  sendPromptListChanged() {
    if (this.isConnected()) {
      this.server.sendPromptListChanged();
    }
  }
};
var EMPTY_OBJECT_JSON_SCHEMA = {
  type: "object",
  properties: {}
};
function isZodTypeLike(value) {
  return value !== null && typeof value === "object" && "parse" in value && typeof value.parse === "function" && "safeParse" in value && typeof value.safeParse === "function";
}
function isZodSchemaInstance(obj) {
  return "_def" in obj || "_zod" in obj || isZodTypeLike(obj);
}
function isZodRawShapeCompat(obj) {
  if (typeof obj !== "object" || obj === null) {
    return false;
  }
  if (isZodSchemaInstance(obj)) {
    return false;
  }
  if (Object.keys(obj).length === 0) {
    return true;
  }
  return Object.values(obj).some(isZodTypeLike);
}
function getZodSchemaObject(schema) {
  if (!schema) {
    return void 0;
  }
  if (isZodRawShapeCompat(schema)) {
    return objectFromShape(schema);
  }
  if (!isZodSchemaInstance(schema)) {
    throw new Error("inputSchema must be a Zod schema or raw shape, received an unrecognized object");
  }
  return schema;
}
function promptArgumentsFromSchema(schema) {
  const shape = getObjectShape(schema);
  if (!shape)
    return [];
  return Object.entries(shape).map(([name, field]) => {
    const description = getSchemaDescription(field);
    const isOptional = isSchemaOptional(field);
    return {
      name,
      description,
      required: !isOptional
    };
  });
}
function getMethodValue(schema) {
  const shape = getObjectShape(schema);
  const methodSchema = shape?.method;
  if (!methodSchema) {
    throw new Error("Schema is missing a method literal");
  }
  const value = getLiteralValue(methodSchema);
  if (typeof value === "string") {
    return value;
  }
  throw new Error("Schema method literal must be a string");
}
function createCompletionResult(suggestions) {
  return {
    completion: {
      values: suggestions.slice(0, 100),
      total: suggestions.length,
      hasMore: suggestions.length > 100
    }
  };
}
var EMPTY_COMPLETION_RESULT = {
  completion: {
    values: [],
    hasMore: false
  }
};

// node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@3.25.76/node_modules/@modelcontextprotocol/sdk/dist/esm/server/stdio.js
import process2 from "node:process";

// node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@3.25.76/node_modules/@modelcontextprotocol/sdk/dist/esm/shared/stdio.js
var STDIO_DEFAULT_MAX_BUFFER_SIZE = 10 * 1024 * 1024;
var ReadBuffer = class {
  constructor(options) {
    this._maxBufferSize = options?.maxBufferSize ?? STDIO_DEFAULT_MAX_BUFFER_SIZE;
  }
  append(chunk) {
    const newSize = (this._buffer?.length ?? 0) + chunk.length;
    if (newSize > this._maxBufferSize) {
      this.clear();
      throw new Error(`ReadBuffer exceeded maximum size of ${this._maxBufferSize} bytes`);
    }
    this._buffer = this._buffer ? Buffer.concat([this._buffer, chunk]) : chunk;
  }
  readMessage() {
    if (!this._buffer) {
      return null;
    }
    const index = this._buffer.indexOf("\n");
    if (index === -1) {
      return null;
    }
    const line = this._buffer.toString("utf8", 0, index).replace(/\r$/, "");
    this._buffer = this._buffer.subarray(index + 1);
    return deserializeMessage(line);
  }
  clear() {
    this._buffer = void 0;
  }
};
function deserializeMessage(line) {
  return JSONRPCMessageSchema.parse(JSON.parse(line));
}
function serializeMessage(message) {
  return JSON.stringify(message) + "\n";
}

// node_modules/.pnpm/@modelcontextprotocol+sdk@1.32.2_zod@3.25.76/node_modules/@modelcontextprotocol/sdk/dist/esm/server/stdio.js
var StdioServerTransport = class {
  constructor(_stdin = process2.stdin, _stdout = process2.stdout, options) {
    this._stdin = _stdin;
    this._stdout = _stdout;
    this._started = false;
    this._ondata = (chunk) => {
      try {
        this._readBuffer.append(chunk);
        this.processReadBuffer();
      } catch (error2) {
        this.onerror?.(error2);
        this.close().catch(() => {
        });
      }
    };
    this._onerror = (error2) => {
      this.onerror?.(error2);
    };
    this._readBuffer = new ReadBuffer({ maxBufferSize: options?.maxBufferSize });
  }
  /**
   * Starts listening for messages on stdin.
   */
  async start() {
    if (this._started) {
      throw new Error("StdioServerTransport already started! If using Server class, note that connect() calls start() automatically.");
    }
    this._started = true;
    this._stdin.on("data", this._ondata);
    this._stdin.on("error", this._onerror);
  }
  processReadBuffer() {
    while (true) {
      try {
        const message = this._readBuffer.readMessage();
        if (message === null) {
          break;
        }
        this.onmessage?.(message);
      } catch (error2) {
        this.onerror?.(error2);
      }
    }
  }
  async close() {
    this._stdin.off("data", this._ondata);
    this._stdin.off("error", this._onerror);
    const remainingDataListeners = this._stdin.listenerCount("data");
    if (remainingDataListeners === 0) {
      this._stdin.pause();
    }
    this._readBuffer.clear();
    this.onclose?.();
  }
  send(message) {
    return new Promise((resolve5) => {
      const json = serializeMessage(message);
      if (this._stdout.write(json)) {
        resolve5();
      } else {
        this._stdout.once("drain", resolve5);
      }
    });
  }
};

// src/server.mjs
import { fileURLToPath as fileURLToPath2 } from "node:url";

// src/status-shard.mjs
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdir, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { homedir } from "node:os";
var CONFIG_DIR_NAME = join(".config", "dsh-crew");
function configDir() {
  return join(homedir(), CONFIG_DIR_NAME);
}
function shardDir() {
  return join(configDir(), "status.d");
}
var SHARD_FRESH_MS = 30 * 60 * 1e3;
var DEFAULT_PUBLISH_DEBOUNCE_MS = 250;
var SETTLED_STATUSES = /* @__PURE__ */ new Set(["done", "failed", "cancelled", "needs_input", "cancelled_by_user"]);
var SHARD_HISTORY_LIMIT = 50;
function timestampOf(job) {
  const ended = Date.parse(job?.endedAt ?? "");
  if (Number.isFinite(ended)) return ended;
  const started = Date.parse(job?.startedAt ?? "");
  return Number.isFinite(started) ? started : 0;
}
function clampShardJobs(jobs2, limit = SHARD_HISTORY_LIMIT) {
  if (!Array.isArray(jobs2)) return [];
  const live = [];
  const settled = [];
  for (const job of jobs2) {
    if (SETTLED_STATUSES.has(job?.status)) settled.push(job);
    else live.push(job);
  }
  if (settled.length <= limit) return [...jobs2];
  settled.sort((a, b) => timestampOf(b) - timestampOf(a));
  return [...live, ...settled.slice(0, limit)];
}
var sleep = (ms) => new Promise((resolve5) => {
  setTimeout(resolve5, ms);
});
var RENAME_RETRY_DELAYS_MS = [20, 60, 120];
function isRenameContention(err) {
  const code = err?.code;
  return code === "EPERM" || code === "EBUSY" || code === "EACCES";
}
async function writeShardAtomically(file, tmpFile, json, fsOps = {}) {
  const renameOp = fsOps.rename ?? rename;
  const writeOp = fsOps.writeFile ?? writeFile;
  const unlinkOp = fsOps.unlink ?? unlink;
  const sleepOp = fsOps.sleep ?? sleep;
  const delays = fsOps.retryDelaysMs ?? RENAME_RETRY_DELAYS_MS;
  const shouldAbort = typeof fsOps.shouldAbort === "function" ? fsOps.shouldAbort : null;
  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    if (shouldAbort?.()) {
      try {
        await unlinkOp(tmpFile);
      } catch {
      }
      return false;
    }
    try {
      await renameOp(tmpFile, file);
      return true;
    } catch (err) {
      if (!isRenameContention(err)) break;
      if (attempt === delays.length) break;
      await sleepOp(delays[attempt]);
    }
  }
  if (shouldAbort?.()) {
    try {
      await unlinkOp(tmpFile);
    } catch {
    }
    return false;
  }
  try {
    await writeOp(file, json);
  } catch {
    try {
      await unlinkOp(tmpFile);
    } catch {
    }
    return false;
  }
  try {
    await unlinkOp(tmpFile);
  } catch {
  }
  return true;
}
function createShardWriter(kind, { debounceMs } = {}) {
  const writer = `${kind}-${process.pid}`;
  const resolvedDebounce = debounceMs === void 0 ? kind === "mcp" ? 0 : DEFAULT_PUBLISH_DEBOUNCE_MS : Math.max(0, Number(debounceMs) || 0);
  const filePath = () => join(shardDir(), `${writer}.json`);
  const tmpPath = () => `${filePath()}.tmp`;
  let debounceTimer = null;
  let pendingJson = null;
  let writing = null;
  let writeGeneration = 0;
  let disposed = false;
  let lastWrite = Promise.resolve();
  const cleanup = () => {
    if (debounceTimer !== null) {
      try {
        clearTimeout(debounceTimer);
      } catch {
      }
      debounceTimer = null;
    }
    pendingJson = null;
    try {
      rmSync(filePath(), { force: true });
    } catch {
    }
    try {
      rmSync(tmpPath(), { force: true });
    } catch {
    }
  };
  const flushNow = () => {
    if (disposed || writing !== null) return lastWrite;
    const json = pendingJson;
    if (json === null) return lastWrite;
    pendingJson = null;
    const targetFile = filePath();
    const targetTmp = tmpPath();
    const myGen = writeGeneration;
    writing = (async () => {
      try {
        if (disposed || myGen !== writeGeneration) return;
        await mkdir(shardDir(), { recursive: true });
        if (disposed || myGen !== writeGeneration) return;
        await writeFile(targetTmp, json);
        if (disposed || myGen !== writeGeneration) {
          try {
            await unlink(targetTmp);
          } catch {
          }
          return;
        }
        await writeShardAtomically(targetFile, targetTmp, json, {
          shouldAbort: () => disposed || myGen !== writeGeneration
        });
        if (disposed) {
          try {
            await unlink(targetTmp);
          } catch {
          }
          try {
            await unlink(targetFile);
          } catch {
          }
        }
      } catch {
      } finally {
        if (disposed) {
          try {
            await unlink(targetTmp);
          } catch {
          }
          try {
            await unlink(targetFile);
          } catch {
          }
        }
        writing = null;
      }
    })();
    lastWrite = writing.then(() => {
      if (pendingJson !== null && !disposed) return flushNow();
      return void 0;
    });
    return lastWrite;
  };
  process.once("exit", cleanup);
  return {
    writer,
    // Live views of the paths, so a caller (and a test) sees the current home.
    get file() {
      return filePath();
    },
    get tmpFile() {
      return tmpPath();
    },
    /**
     * Mirror the current state into the shard file.
     *
     * With `debounceMs > 0` (the hub) this only records the payload and arms
     * one coalescing timer, so a burst of `onEvent` publishes costs ONE write
     * and never blocks the event loop that has to deliver the next event.
     *
     * With `debounceMs === 0` (the MCP/standalone writer, see createShardWriter)
     * it writes synchronously through `publishNow()`, because that caller's
     * contract is "the file holds this state when I return" — every call, not
     * just the first one. `publishNow` drops any queued async state so a
     * synchronous write always wins over an older debounced one.
     */
    publish(jobs2) {
      if (disposed) return;
      if (resolvedDebounce <= 0) {
        this.publishNow(jobs2);
        return;
      }
      const snapshot = clampShardJobs(jobs2);
      pendingJson = JSON.stringify({ updatedAt: (/* @__PURE__ */ new Date()).toISOString(), writer, jobs: snapshot });
      if (debounceTimer !== null) return;
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        flushNow();
      }, resolvedDebounce);
      debounceTimer.unref?.();
    },
    /**
     * Publish by blocking the caller until the shard is on disk.
     *
     * Used directly by the synchronous (`debounceMs <= 0`) mode of `publish()`
     * above. The debounced path is the right default for a chatty caller, but
     * `src/jobs.mjs#publishStatus` has always meant "the file now exists", and
     * its callers — including the install/status tooling and the tests — read
     * it immediately afterwards. That path is a handful of calls per job
     * lifecycle, never per event, so blocking there costs nothing and keeps the
     * observable behaviour byte-for-byte what it was.
     *
     * Synchronous on purpose and deliberately NOT atomic-renamed: it mirrors the
     * original single `writeFileSync` exactly, so nothing downstream can observe
     * a changed write discipline on that path.
     */
    publishNow(jobs2) {
      if (disposed) return;
      const snapshot = clampShardJobs(jobs2);
      const json = JSON.stringify({ updatedAt: (/* @__PURE__ */ new Date()).toISOString(), writer, jobs: snapshot });
      if (debounceTimer !== null) {
        try {
          clearTimeout(debounceTimer);
        } catch {
        }
        debounceTimer = null;
      }
      pendingJson = null;
      writeGeneration += 1;
      try {
        mkdirSync(shardDir(), { recursive: true });
        writeFileSync(filePath(), json);
      } catch {
      }
    },
    /** Resolve once everything published so far has landed on disk. */
    async flush() {
      if (debounceTimer !== null) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      flushNow();
      for (let i = 0; i < 100; i += 1) {
        const active = writing ?? lastWrite;
        await active.catch(() => {
        });
        if (writing === null && pendingJson === null) return;
        flushNow();
        if (writing === null && pendingJson === null) return;
      }
    },
    dispose: () => {
      disposed = true;
      process.off("exit", cleanup);
      cleanup();
    }
  };
}

// src/jobs.mjs
var MAX_LOCAL_JOBS = 200;
var jobs = /* @__PURE__ */ new Map();
var shard = createShardWriter("mcp");
function pruneJobs() {
  if (jobs.size <= MAX_LOCAL_JOBS) return;
  for (const [id, j] of jobs) {
    if (jobs.size <= MAX_LOCAL_JOBS) break;
    if (j.status !== "running") jobs.delete(id);
  }
}
function backendOf(j) {
  return j.backend ?? "cli";
}
function profileOf(j) {
  return j.profile ?? null;
}
function modeOf(j) {
  return j.mode ?? "cli";
}
function clipTask(task, cap = 300) {
  return task.length > cap ? task.slice(0, cap) + "\u2026" : task;
}
function publishStatus() {
  pruneJobs();
  shard.publish([...jobs.values()].map((j) => ({
    id: j.id,
    tier: j.tier,
    model: j.model,
    provider: j.provider,
    effort: j.effort,
    status: j.status,
    source: j.source,
    task: clipTask(j.task),
    cwd: j.cwd,
    turn: j.turn,
    step: j.step,
    toolCalls: j.toolCalls,
    currentTool: j.currentTool,
    tokens: j.tokens,
    backend: backendOf(j),
    profile: profileOf(j),
    mode: modeOf(j),
    permission: j.permission ?? null,
    effective_sandbox_mode: j.effective_sandbox_mode ?? null,
    preset: j.preset ?? null,
    ...j.permission_warning ? { permission_warning: j.permission_warning } : {},
    ...j.worktree_path ? { worktree_path: j.worktree_path } : {},
    ...j.isolation ? { isolation: j.isolation } : {},
    ...j.degraded_from ? { degraded_from: j.degraded_from } : {},
    liveness: j.liveness ?? null,
    // WPC10: last CLI stream event, so the panel can say how long a stalled
    // job has been quiet (mirrors v.activity.lastEventAt used by the MCP tools).
    activityLastEventAt: j.activity?.lastEventAt ?? null,
    // WPC14: the OS process behind the job (CLI workers: detached process
    // group). Hub jobs publish through hub/index.mjs and carry no pid. Ghost
    // tombstones snapshot this mirror, so the pid rides into the board's ghost
    // registry.
    pid: j.pid ?? null,
    pgid: j.pgid ?? null,
    origin_depth: j.origin_depth ?? null,
    origin_chain: j.origin_chain ?? null,
    startedAt: j.startedAt,
    endedAt: j.endedAt
  })));
}
function jobView(j, { withResult = false } = {}) {
  const v = {
    id: j.id,
    tier: j.tier,
    model: j.model,
    provider: j.provider,
    effort: j.effort,
    status: j.status,
    source: j.source,
    task: clipTask(j.task),
    turn: j.turn,
    step: j.step,
    currentTool: j.currentTool,
    tokens: j.tokens,
    toolCalls: j.toolCalls,
    backend: backendOf(j),
    profile: profileOf(j),
    mode: modeOf(j),
    cwd: j.cwd,
    permission: j.permission ?? null,
    effective_sandbox_mode: j.effective_sandbox_mode ?? null,
    preset: j.preset ?? null,
    ...j.permission_warning ? { permission_warning: j.permission_warning } : {},
    ...j.worktree_path ? { worktree_path: j.worktree_path } : {},
    ...j.isolation ? { isolation: j.isolation } : {},
    ...j.degraded_from ? { degraded_from: j.degraded_from } : {},
    // WPC14: pid (+ pgid when the worker leads its own process group) so the
    // panel can probe and kill the OS process of an orphaned ghost job.
    pid: j.pid ?? null,
    pgid: j.pgid ?? null,
    origin_depth: j.origin_depth ?? null,
    origin_chain: j.origin_chain ?? null,
    startedAt: j.startedAt,
    endedAt: j.endedAt
  };
  if (j.activity) {
    v.activity = {
      events: j.activity.events,
      lastEventAt: j.activity.lastEventAt,
      staleSeconds: j.activity.lastEventAt ? Math.round((Date.now() - Date.parse(j.activity.lastEventAt)) / 1e3) : null
    };
    v.liveness = j.liveness ?? null;
  }
  if (withResult) {
    v.result = j.result;
    v.error = j.error;
    v.stopReason = j.stopReason;
  }
  return v;
}
function listJobs() {
  return [...jobs.values()];
}
function getJob(id) {
  return jobs.get(id);
}
function registerJob(job) {
  jobs.set(job.id, job);
  pruneJobs();
  publishStatus();
  return job;
}
async function waitJob(id, timeoutMs) {
  const job = jobs.get(id);
  if (!job) throw new Error(`no such job: ${id}`);
  if (job.status !== "running") return job;
  let timer;
  let waiter;
  try {
    await Promise.race([
      new Promise((res) => {
        waiter = res;
        job.waiters.push(res);
      }),
      timeoutMs ? new Promise((res) => {
        timer = setTimeout(res, timeoutMs);
      }) : new Promise(() => {
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    if (waiter) {
      const idx = job.waiters.indexOf(waiter);
      if (idx >= 0) job.waiters.splice(idx, 1);
    }
  }
  return job;
}
async function cancelJob(id) {
  const job = jobs.get(id);
  if (!job) throw new Error(`no such job: ${id}`);
  if (job.status !== "running") return job;
  job.status = "cancelled";
  job.error = "cancelled by request";
  try {
    await job.harness?.close();
  } catch {
  }
  publishStatus();
  return job;
}

// src/config-store.mjs
import { existsSync, mkdirSync as mkdirSync2, readFileSync as readFileSync2, renameSync, unlinkSync, writeFileSync as writeFileSync2 } from "node:fs";
import { homedir as homedir2 } from "node:os";
import { basename, dirname, join as join2 } from "node:path";

// src/tier-binding.mjs
var MAX_CUSTOM_TIERS = 64;
var MAX_CUSTOM_TIER_ID_LENGTH = 128;
var CUSTOM_TIER_ID_RE = /^[^\s\u0000-\u001F\u007F-\u009F]+$/u;
var CONTROL_CHARS_RE = /[\u0000-\u001F\u007F-\u009F]/u;
var ConfigValidationError = class extends Error {
  /**
   * @param {string} message
   * @param {{ code?: string }} [options]
   */
  constructor(message, { code = "INVALID_CONFIG" } = {}) {
    super(message);
    this.name = "ConfigValidationError";
    this.code = code;
  }
};
var DEFAULT_TIER_BINDING = Object.freeze({
  flash: Object.freeze({ provider: "deepseek-official", model: "deepseek-v4-flash" }),
  pro: Object.freeze({ provider: "deepseek-official", model: "deepseek-v4-pro" })
});
var TIERS = Object.freeze(["flash", "pro"]);
function configured(value) {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : void 0;
}
function parseCustomTierEntry(entry, index) {
  if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
    return { ok: false, reason: `custom_tiers[${index}] must be an object` };
  }
  const obj = (
    /** @type {Record<string, unknown>} */
    entry
  );
  if (typeof obj.id !== "string") {
    return { ok: false, reason: `custom_tiers[${index}].id must be a string` };
  }
  const id = obj.id.trim();
  if (id.length < 1 || id.length > MAX_CUSTOM_TIER_ID_LENGTH) {
    return { ok: false, reason: `custom_tiers[${index}].id must be 1..${MAX_CUSTOM_TIER_ID_LENGTH} characters` };
  }
  if (!CUSTOM_TIER_ID_RE.test(id)) {
    return { ok: false, reason: `custom_tiers[${index}].id contains forbidden whitespace or control characters` };
  }
  const lowerId = id.toLowerCase();
  if (lowerId === "flash" || lowerId === "pro") {
    return { ok: false, reason: `custom_tiers[${index}].id ${JSON.stringify(id)} is reserved (cannot be "flash" or "pro")` };
  }
  if (typeof obj.provider !== "string") {
    return { ok: false, reason: `custom_tiers[${index}].provider must be a string` };
  }
  const provider = obj.provider.trim();
  if (provider === "") {
    return { ok: false, reason: `custom_tiers[${index}].provider must be non-empty` };
  }
  if (CONTROL_CHARS_RE.test(provider)) {
    return { ok: false, reason: `custom_tiers[${index}].provider contains forbidden control characters` };
  }
  if (typeof obj.model !== "string") {
    return { ok: false, reason: `custom_tiers[${index}].model must be a string` };
  }
  const model = obj.model.trim();
  if (model === "") {
    return { ok: false, reason: `custom_tiers[${index}].model must be non-empty` };
  }
  if (CONTROL_CHARS_RE.test(model)) {
    return { ok: false, reason: `custom_tiers[${index}].model contains forbidden control characters` };
  }
  let preset = "default";
  if (obj.preset !== void 0 && obj.preset !== null) {
    if (typeof obj.preset !== "string") {
      return { ok: false, reason: `custom_tiers[${index}].preset must be a string` };
    }
    const trimmedPreset = obj.preset.trim();
    if (trimmedPreset !== "") {
      if (CONTROL_CHARS_RE.test(trimmedPreset)) {
        return { ok: false, reason: `custom_tiers[${index}].preset contains forbidden control characters` };
      }
      preset = trimmedPreset;
    }
  }
  return { ok: true, value: { id, provider, model, preset } };
}
function validateCustomTiers(raw) {
  if (raw === void 0) return [];
  if (!Array.isArray(raw)) {
    throw new ConfigValidationError("custom_tiers must be an array");
  }
  if (raw.length > MAX_CUSTOM_TIERS) {
    throw new ConfigValidationError(`custom_tiers must have at most ${MAX_CUSTOM_TIERS} entries (got ${raw.length})`);
  }
  const out = [];
  const seenIds = /* @__PURE__ */ new Set();
  for (let i = 0; i < raw.length; i += 1) {
    const parsed = parseCustomTierEntry(raw[i], i);
    if (!parsed.ok) {
      throw new ConfigValidationError(
        /** @type {{ ok: false, reason: string }} */
        parsed.reason
      );
    }
    const lowerId = parsed.value.id.toLowerCase();
    if (seenIds.has(lowerId)) {
      throw new ConfigValidationError(
        `custom_tiers[${i}].id ${JSON.stringify(parsed.value.id)} duplicates an earlier custom tier (case-insensitive)`
      );
    }
    seenIds.add(lowerId);
    out.push(parsed.value);
  }
  return out;
}
function normalizeCustomTiers(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seenIds = /* @__PURE__ */ new Set();
  for (let i = 0; i < raw.length; i += 1) {
    if (out.length >= MAX_CUSTOM_TIERS) break;
    const parsed = parseCustomTierEntry(raw[i], i);
    if (!parsed.ok) continue;
    const lowerId = parsed.value.id.toLowerCase();
    if (seenIds.has(lowerId)) continue;
    seenIds.add(lowerId);
    out.push(parsed.value);
  }
  return out;
}
function findCustomTier(tier, config2 = {}) {
  if (typeof tier !== "string" || tier === "") return void 0;
  return normalizeCustomTiers(config2?.custom_tiers).find((entry) => entry.id === tier);
}
function isKnownTier(tier, config2 = {}) {
  return typeof tier === "string" && (TIERS.includes(tier) || Boolean(findCustomTier(tier, config2)));
}
function listKnownTiers(config2 = {}) {
  return [...TIERS, ...normalizeCustomTiers(config2?.custom_tiers).map((entry) => entry.id)];
}
function describeCustomTiers(config2 = {}) {
  return normalizeCustomTiers(config2?.custom_tiers).map((entry) => ({
    id: entry.id,
    provider: entry.provider,
    model: entry.model,
    preset: entry.preset,
    explicit_opt_in: true
  }));
}
function resolveTierBinding(tier, config2 = {}) {
  if (typeof tier === "string" && Object.hasOwn(DEFAULT_TIER_BINDING, tier)) {
    const fallback = DEFAULT_TIER_BINDING[tier];
    return {
      provider: configured(config2[`${tier}_provider`]) ?? fallback.provider,
      model: configured(config2[`${tier}_model`]) ?? fallback.model
    };
  }
  const custom3 = typeof tier === "string" ? findCustomTier(tier, config2) : void 0;
  if (custom3 !== void 0) {
    return {
      provider: custom3.provider,
      model: custom3.model
    };
  }
  throw new Error(`unknown tier "${tier}" (expected: ${listKnownTiers(config2).join(", ")})`);
}
function isCustomBinding(tier, config2 = {}) {
  const resolved = resolveTierBinding(tier, config2);
  if (typeof tier === "string" && Object.hasOwn(DEFAULT_TIER_BINDING, tier)) {
    const fallback = DEFAULT_TIER_BINDING[tier];
    return resolved.provider !== fallback.provider || resolved.model !== fallback.model;
  }
  return true;
}
function describeBindings(config2 = {}) {
  const out = {};
  for (const tier of TIERS) {
    out[tier] = { ...resolveTierBinding(tier, config2), custom: isCustomBinding(tier, config2) };
  }
  return out;
}
function bindingKey(binding) {
  return `${binding.provider}\0${binding.model}`;
}
function configuredBindings(config2 = {}) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const tier of TIERS) {
    const binding = resolveTierBinding(tier, config2);
    const key = bindingKey(binding);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ provider: binding.provider, model: binding.model });
  }
  for (const entry of normalizeCustomTiers(config2?.custom_tiers)) {
    const key = bindingKey(entry);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ provider: entry.provider, model: entry.model });
  }
  return out;
}
function isBindingAllowed(binding, config2 = {}) {
  const provider = typeof binding?.provider === "string" ? binding.provider.trim() : "";
  const model = typeof binding?.model === "string" ? binding.model.trim() : "";
  if (provider === "" || model === "") return false;
  const wanted = bindingKey({ provider, model });
  return configuredBindings(config2).some((allowed) => bindingKey(allowed) === wanted);
}
function formatAllowedBindings(config2 = {}) {
  return configuredBindings(config2).map((binding) => `${binding.provider}/${binding.model}`);
}

// src/hub-profile.mjs
var HUB_PROFILE_RE = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}$/;
var HUB_PROFILE_ERROR = 'hub_profile must be 1..64 characters matching [A-Za-z0-9_][A-Za-z0-9._-]* and must not contain ".."';
function isValidHubProfile(value) {
  return typeof value === "string" && HUB_PROFILE_RE.test(value) && !value.includes("..");
}

// src/config-store.mjs
function getConfigDir(home = homedir2()) {
  return join2(home, ".config", "dsh-crew");
}
function getGlobalConfigFile(home = homedir2()) {
  return join2(getConfigDir(home), "config.json");
}
function readJson(file, fallback) {
  try {
    const raw = readFileSync2(file, "utf8").replace(/^\uFEFF/, "");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
var GLOBAL_CONFIG_DEFAULTS = {
  default_tier: "flash",
  default_effort: "high",
  mode: "auto",
  default_timeout_seconds: 1800,
  hub_url: "http://127.0.0.1:3080",
  // auto = orchestrator picks the tier; flash-only / pro-only clamp every
  // dispatch to one tier at the tool layer regardless of what was requested.
  tier_policy: "auto",
  // When a blocking flash run fails, retry the same task once on pro.
  escalate_on_failure: false,
  // Multimodal bridge: which subscription CLI lends the text-only DS model
  // eyes (describe_image) and a brush (generate_image).
  vision_provider: "off",
  // claude-code | codex | grok | agy | <custom id> | off
  vision_model: "",
  // model passed to the vision CLI; free-form
  imagegen_provider: "off",
  // codex | agy | grok | <custom id> | off
  // User-defined providers, each either an OpenAI-compatible HTTP endpoint or a
  // local command. Entry shape:
  //   { id, name, type: 'api' | 'cli', models: [],
  //     api: base_url, api_key, imagegen_model
  //     cli: vision_command, imagegen_command }
  // CLI commands run via bash with shell-quoted placeholders: vision
  // {image} {question} {model} (stdout is the answer), imagegen
  // {prompt} {output} {size} (must write the file to {output}).
  custom_providers: [],
  // User-added model ids per provider, merged into the panel's model list.
  extra_models: {},
  // Opt-in custom worker tiers: [{ id, provider, model, preset }].
  custom_tiers: [],
  // Which LLM route each worker tier dispatches to. A provider id names a
  // route the HOST already has configured (ctx.llm.listProviders()) — this
  // plugin deliberately does NOT define providers of its own, so a local
  // model (Ollama and friends) is configured once, in DSH, and merely named
  // here. Empty string = the built-in DeepSeek default for that tier.
  flash_provider: "",
  flash_model: "",
  pro_provider: "",
  pro_model: "",
  // Hub-mode agent preset per tier: 'default' follows the DSH roster default.
  preset_flash: "default",
  preset_pro: "default",
  preset_readonly: "",
  // Directory for offloaded large/failed worker reports ('' = <cwd>/.dsh-reports).
  report_dir: "",
  // Opt-in persistent DSH sessions (hub mode + Antigravity only). Off by
  // default: a call passing persistent/session_id errors with
  // PERSISTENT_SESSIONS_DISABLED until this is turned on.
  persistent_sessions: false,
  // Hub reaper for idle persistent sessions, tunable from the settings panel.
  persistent_session_idle_timeout_enabled: true,
  persistent_session_idle_timeout_minutes: 30,
  // Seconds without a session/event before a stalled worker is aborted
  // (0 disables the stall watchdog).
  stall_timeout_sec: 180,
  on_approval: "abort",
  // Hard execution budgets: null = unlimited.
  max_steps: null,
  // positive int | null (unlimited)
  max_output_tokens: null,
  // positive int | null (unlimited)
  // Inline result size threshold: >0 = char threshold, 0 = always offload
  // with a heading index, -1 = never offload.
  inline_max_chars: 5e4,
  // >0 threshold | 0 force offload | -1 force inline
  // Hub discovery / managed-launcher defaults (v0.4.0 Batch 1). These only
  // describe where a caller should look for a hub; nothing here starts one.
  //   hub_target: 'auto' follows the DSH Desktop discovery record first and
  //   falls back to a managed web hub, 'desktop' pins the Desktop record, and
  //   'web' always uses the managed web hub.
  hub_target: "auto",
  // 'auto' | 'desktop' | 'web'
  // Whether a plugin caller may cold-start a managed web hub on its own.
  hub_auto_start: true,
  // Seconds an idle managed hub waits before shutting itself down.
  hub_idle_shutdown_sec: 300,
  // DSH profile a managed hub boots with (`dsh --profile <hub_profile> --no-open --port 0`).
  hub_profile: "web",
  // Seconds a managed-hub boot may take before it is reported as timed out.
  hub_boot_timeout_sec: 60
};
function readGlobalConfig() {
  const raw = readJson(getGlobalConfigFile(), {});
  const parsed = isPlainObject3(raw) ? raw : {};
  const merged = { ...GLOBAL_CONFIG_DEFAULTS };
  for (const key of Object.keys(GLOBAL_CONFIG_DEFAULTS)) {
    if (!Object.hasOwn(parsed, key)) continue;
    const rawValue = parsed[key];
    if (key === "mode") {
      if (String(rawValue) === "standalone") {
        merged.mode = "auto";
        continue;
      }
    }
    if (key === "custom_tiers") {
      merged.custom_tiers = normalizeCustomTiers(rawValue);
      continue;
    }
    try {
      merged[key] = validateConfigValue(key, rawValue);
    } catch {
      merged[key] = GLOBAL_CONFIG_DEFAULTS[key];
    }
  }
  return merged;
}
var CONTROL_CHARS_RE2 = /[\u0000-\u001F\u007F-\u009F]/u;
function isPlainObject3(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function invalid(message) {
  return new ConfigValidationError(message);
}
function assertEnum(key, value, allowed) {
  if (!allowed.includes(value)) {
    throw invalid(`${key} must be one of ${allowed.map((v) => JSON.stringify(v)).join(", ")}`);
  }
}
function assertIntegerInRange(key, value, min, max) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw invalid(`${key} must be an integer in ${min}..${max}`);
  }
}
function assertBoolean(key, value) {
  if (typeof value !== "boolean") throw invalid(`${key} must be a boolean`);
}
function assertStringNoControl(key, value) {
  if (typeof value !== "string" || CONTROL_CHARS_RE2.test(value)) {
    throw invalid(`${key} must be a string without control characters`);
  }
}
function isStrictLoopbackIpv4(host) {
  const m = /^127\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/.exec(host);
  if (!m) return false;
  return Number(m[1]) <= 255 && Number(m[2]) <= 255 && Number(m[3]) <= 255;
}
function isValidLoopbackHubUrl(value) {
  if (value !== value.trim()) return false;
  if (/[\\?#]/.test(value)) return false;
  const protoMatch = /^https?:\/\//i.exec(value);
  if (!protoMatch) return false;
  const rest = value.slice(protoMatch[0].length);
  const authority = rest.split("/", 1)[0];
  if (!authority || /[\s@\\]/.test(authority)) return false;
  let rawHost;
  let explicitPort = null;
  if (authority.startsWith("[")) {
    const closeIdx = authority.indexOf("]");
    if (closeIdx === -1) return false;
    rawHost = authority.slice(0, closeIdx + 1).toLowerCase();
    const afterBracket = authority.slice(closeIdx + 1);
    if (afterBracket !== "") {
      const pm = /^:(\d+)$/.exec(afterBracket);
      if (!pm) return false;
      explicitPort = Number(pm[1]);
    }
  } else {
    const hostPortMatch = /^([^:]+)(?::(\d+))?$/.exec(authority);
    if (!hostPortMatch) return false;
    rawHost = hostPortMatch[1].toLowerCase();
    if (hostPortMatch[2] !== void 0) explicitPort = Number(hostPortMatch[2]);
  }
  if (explicitPort !== null && (!Number.isInteger(explicitPort) || explicitPort < 1 || explicitPort > 65535)) {
    return false;
  }
  if (rawHost !== "localhost" && rawHost !== "[::1]" && !isStrictLoopbackIpv4(rawHost)) {
    return false;
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  if (parsed.username !== "" || parsed.password !== "") return false;
  if (parsed.search !== "" || parsed.hash !== "") return false;
  const host = parsed.hostname.toLowerCase();
  return host === "localhost" || host === "[::1]" || isStrictLoopbackIpv4(host);
}
function validateCustomProvider(entry, index) {
  if (!isPlainObject3(entry)) throw invalid(`custom_providers[${index}] must be an object`);
  const obj = (
    /** @type {Record<string, unknown>} */
    entry
  );
  for (const key of ["id", "name", "base_url", "api_key", "imagegen_model"]) {
    if (obj[key] !== void 0) {
      assertStringNoControl(`custom_providers[${index}].${key}`, obj[key]);
    }
  }
  if (obj.type !== void 0) {
    assertEnum(`custom_providers[${index}].type`, obj.type, ["api", "cli"]);
  }
  if (obj.models !== void 0) {
    if (!Array.isArray(obj.models)) {
      throw invalid(`custom_providers[${index}].models must be an array`);
    }
    for (let j = 0; j < obj.models.length; j += 1) {
      const m = obj.models[j];
      if (typeof m === "string") {
        if (CONTROL_CHARS_RE2.test(m)) {
          throw invalid(`custom_providers[${index}].models[${j}] must not contain control characters`);
        }
      } else if (isPlainObject3(m)) {
        const mo = (
          /** @type {Record<string, unknown>} */
          m
        );
        const hasId = typeof mo.id === "string" && mo.id.trim() !== "";
        const hasModel = typeof mo.model === "string" && mo.model.trim() !== "";
        if (!hasId && !hasModel) {
          throw invalid(`custom_providers[${index}].models[${j}] must have a non-empty string id or model`);
        }
        if (mo.id !== void 0) assertStringNoControl(`custom_providers[${index}].models[${j}].id`, mo.id);
        if (mo.model !== void 0) assertStringNoControl(`custom_providers[${index}].models[${j}].model`, mo.model);
        if (mo.name !== void 0) assertStringNoControl(`custom_providers[${index}].models[${j}].name`, mo.name);
      } else {
        throw invalid(`custom_providers[${index}].models[${j}] must be a string or object`);
      }
    }
  }
  for (const cmdKey of ["vision_command", "imagegen_command"]) {
    const cmd = obj[cmdKey];
    if (cmd === void 0) continue;
    if (typeof cmd === "string") {
      if (CONTROL_CHARS_RE2.test(cmd)) {
        throw invalid(`custom_providers[${index}].${cmdKey} must not contain control characters`);
      }
    } else if (Array.isArray(cmd) && cmd.length > 0 && cmd.every((part) => typeof part === "string" && !CONTROL_CHARS_RE2.test(part))) {
    } else {
      throw invalid(`custom_providers[${index}].${cmdKey} must be a string or non-empty string array without control characters`);
    }
  }
  if (obj.capabilities !== void 0) {
    if (Array.isArray(obj.capabilities)) {
      if (obj.capabilities.some((c) => typeof c !== "string" || CONTROL_CHARS_RE2.test(c))) {
        throw invalid(`custom_providers[${index}].capabilities must be an array of strings without control characters`);
      }
    } else if (isPlainObject3(obj.capabilities)) {
      for (const [ck, cv] of Object.entries(obj.capabilities)) {
        if (CONTROL_CHARS_RE2.test(ck) || typeof cv !== "boolean") {
          throw invalid(`custom_providers[${index}].capabilities[${JSON.stringify(ck)}] must be a boolean`);
        }
      }
    } else {
      throw invalid(`custom_providers[${index}].capabilities must be an array of strings or a boolean map`);
    }
  }
}
function validateConfigValue(key, value) {
  switch (key) {
    case "default_tier":
      assertEnum(key, value, ["flash", "pro"]);
      return value;
    case "default_effort":
      assertEnum(key, value, ["off", "high", "max"]);
      return value;
    case "mode":
      assertEnum(key, value, ["auto", "hub", "standalone"]);
      return value;
    case "tier_policy":
      assertEnum(key, value, ["auto", "flash-only", "pro-only"]);
      return value;
    case "on_approval":
      assertEnum(key, value, ["abort", "wait", "deny"]);
      return value;
    case "hub_target":
      assertEnum(key, value, ["auto", "desktop", "web"]);
      return value;
    case "default_timeout_seconds":
      assertIntegerInRange(key, value, 1, 7200);
      return value;
    case "persistent_session_idle_timeout_minutes":
      assertIntegerInRange(key, value, 1, 1440);
      return value;
    case "stall_timeout_sec":
      assertIntegerInRange(key, value, 0, 7200);
      return value;
    case "max_steps":
    case "max_output_tokens":
      if (value !== null && !(typeof value === "number" && Number.isInteger(value) && value > 0)) {
        throw invalid(`${key} must be null or a positive integer`);
      }
      return value;
    case "inline_max_chars":
      if (typeof value !== "number" || !Number.isInteger(value) || value < -1) {
        throw invalid(`${key} must be an integer >= -1`);
      }
      return value;
    case "hub_idle_shutdown_sec":
      assertIntegerInRange(key, value, 0, 86400);
      return value;
    case "hub_boot_timeout_sec":
      assertIntegerInRange(key, value, 1, 120);
      return value;
    case "escalate_on_failure":
    case "persistent_sessions":
    case "persistent_session_idle_timeout_enabled":
    case "hub_auto_start":
      assertBoolean(key, value);
      return value;
    case "vision_provider":
    case "vision_model":
    case "imagegen_provider":
    case "flash_provider":
    case "flash_model":
    case "pro_provider":
    case "pro_model":
    case "preset_flash":
    case "preset_pro":
    case "preset_readonly":
    case "report_dir":
      assertStringNoControl(key, value);
      return value;
    case "hub_url": {
      assertStringNoControl(key, value);
      if (value !== "" && !isValidLoopbackHubUrl(
        /** @type {string} */
        value
      )) {
        throw invalid("hub_url must be empty or a credential-free loopback http(s) URL (127.x.x.x, localhost, or [::1])");
      }
      return value;
    }
    case "custom_providers": {
      if (!Array.isArray(value)) throw invalid("custom_providers must be an array");
      for (let i = 0; i < value.length; i += 1) {
        validateCustomProvider(value[i], i);
      }
      return value;
    }
    case "extra_models": {
      if (!isPlainObject3(value)) throw invalid("extra_models must be an object");
      for (const [provider, models] of Object.entries(value)) {
        if (!Array.isArray(models) || models.some((model) => typeof model !== "string")) {
          throw invalid(`extra_models[${JSON.stringify(provider)}] must be an array of strings`);
        }
      }
      return value;
    }
    case "custom_tiers":
      return validateCustomTiers(value);
    case "hub_profile":
      if (!isValidHubProfile(value)) throw invalid(HUB_PROFILE_ERROR);
      return value;
    default:
      return value;
  }
}

// src/plugin-env.mjs
import { homedir as homedir3 } from "node:os";
import { join as join3 } from "node:path";
var PLUGIN_ENV_PREFIX = "DSHPLUGIN_";
var LEGACY_ENV_PREFIX = "DSH_";
var PLUGIN_LABEL = "dsh-crew";
var warned = /* @__PURE__ */ new Set();
function pluginEnvName(suffix) {
  return PLUGIN_ENV_PREFIX + suffix;
}
function legacyEnvName(suffix) {
  return LEGACY_ENV_PREFIX + suffix;
}
function resolveDshHome({ env = process.env, home = env?.HOME || env?.USERPROFILE || homedir3() } = {}) {
  const configured2 = env?.DSH_HOME;
  if (typeof configured2 === "string" && configured2.trim() !== "") return configured2.trim();
  return join3(home, ".dsh");
}
function pluginEnv(suffix, options = {}) {
  const env = options.env ?? process.env;
  const warn = options.warn ?? ((message) => {
    process.stderr.write(message + "\n");
  });
  const current = pluginEnvName(suffix);
  const legacy = legacyEnvName(suffix);
  const hasCurrent = env[current] !== void 0;
  const hasLegacy = env[legacy] !== void 0;
  if (hasLegacy && !warned.has(legacy)) {
    warned.add(legacy);
    warn(
      `${PLUGIN_LABEL}: ${legacy} is deprecated; rename it to ${current}` + (hasCurrent ? ` (${current} is also set and takes precedence)` : "") + `. DSH reserves the ${LEGACY_ENV_PREFIX} prefix for itself: a .env file that sets ${legacy} makes the host abort at startup, so REPLACE the old assignment \u2014 adding the new name beside it does not help.`
    );
  }
  return hasCurrent ? env[current] : env[legacy];
}

// src/hub-discovery.mjs
import { randomBytes } from "node:crypto";
import { mkdirSync as mkdirSync3, readdirSync as readdirSync2, readFileSync as readFileSync3, renameSync as renameSync2, rmSync as rmSync2, writeFileSync as writeFileSync3 } from "node:fs";
import { homedir as homedir4 } from "node:os";
import { basename as basename2, dirname as dirname2, join as join4 } from "node:path";
var DEFAULT_DISCOVERY_FILE = join4(homedir4(), ".config", "dsh-crew", "hub.json");
var DEFAULT_MANAGED_DISCOVERY_FILE = join4(homedir4(), ".config", "dsh-crew", "managed-hub.json");
var DEFAULT_HUB_BOOT_LOCK_FILE = join4(homedir4(), ".config", "dsh-crew", "hub-boot.lock");
var DEFAULT_MANAGED_HUB_LOG_FILE = join4(homedir4(), ".config", "dsh-crew", "managed-hub.log");
function defaultDiscoveryFile() {
  return join4(homedir4(), ".config", "dsh-crew", "hub.json");
}
function defaultManagedDiscoveryFile() {
  return join4(homedir4(), ".config", "dsh-crew", "managed-hub.json");
}
function defaultHubBootLockFile() {
  return join4(homedir4(), ".config", "dsh-crew", "hub-boot.lock");
}
function defaultManagedHubLogFile() {
  return join4(homedir4(), ".config", "dsh-crew", "managed-hub.log");
}
var SLEEP_I32 = new Int32Array(new SharedArrayBuffer(4));
function decodeMapped127Ipv4(bareHost) {
  const dotted = /^::ffff:(127(?:\.\d{1,3}){3})$/.exec(bareHost);
  if (dotted) return dotted[1];
  const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(bareHost);
  if (!hex) return null;
  const hi = Number.parseInt(hex[1], 16);
  const lo = Number.parseInt(hex[2], 16);
  if (hi >> 8 !== 127) return null;
  return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
}
function normalizeLoopbackHubUrl(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed === "" || /[\x00-\x1f\x7f]/.test(trimmed)) return null;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  if (parsed.username !== "" || parsed.password !== "") return null;
  const authority = trimmed.replace(/^https?:\/\//i, "").split(/[/\\?#]/, 1)[0];
  const authMatch = /^(?:\[[^\]]+\]|[^:@/\\?#]+):(\d+)$/.exec(authority);
  if (!authMatch) return null;
  const explicitPort = authMatch[1];
  const portNum = Number(explicitPort);
  if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) return null;
  const defaultPort = parsed.protocol === "https:" ? 443 : 80;
  const parsedPort = parsed.port !== "" ? Number(parsed.port) : defaultPort;
  if (parsedPort !== portNum) return null;
  const isLoopbackIpv4 = (host) => {
    const parts = host.split(".");
    if (parts.length !== 4 || parts[0] !== "127") return false;
    return parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) >= 0 && Number(part) <= 255);
  };
  const rawHost = parsed.hostname.toLowerCase();
  const bare = rawHost.startsWith("[") && rawHost.endsWith("]") ? rawHost.slice(1, -1) : rawHost;
  const mapped = decodeMapped127Ipv4(bare);
  let normalizedHost = null;
  if (bare === "localhost" || bare === "localhost.") {
    normalizedHost = "localhost";
  } else if (isLoopbackIpv4(bare)) {
    normalizedHost = bare;
  } else if (bare === "::1") {
    normalizedHost = "[::1]";
  } else if (bare === "0.0.0.0" || bare === "::") {
    normalizedHost = "127.0.0.1";
  } else if (mapped !== null && isLoopbackIpv4(mapped)) {
    normalizedHost = mapped;
  }
  if (normalizedHost === null) return null;
  return `${parsed.protocol}//${normalizedHost}:${portNum}`;
}
function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    if (err?.code === "ESRCH") return false;
    if (err?.code === "EPERM") return true;
    return null;
  }
}
function attachOptionalFields(entry, source) {
  if (typeof source.kind === "string" && source.kind !== "") entry.kind = source.kind;
  if (typeof source.profile === "string" && source.profile !== "") entry.profile = source.profile;
  if (typeof source.managed === "boolean") entry.managed = source.managed;
  return entry;
}
function readDiscoveryAt(file) {
  try {
    const parsed = JSON.parse(readFileSync3(file, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const url = normalizeLoopbackHubUrl(parsed.url);
    if (url === null) return null;
    const pid = Number.isInteger(parsed.pid) && parsed.pid > 0 ? parsed.pid : null;
    const startedAt = typeof parsed.startedAt === "string" && parsed.startedAt !== "" ? parsed.startedAt : null;
    const updatedAt = typeof parsed.updatedAt === "string" && parsed.updatedAt !== "" ? parsed.updatedAt : null;
    return attachOptionalFields({ url, pid, startedAt, updatedAt }, parsed);
  } catch {
    return null;
  }
}
function readHubDiscovery({ file = defaultDiscoveryFile() } = {}) {
  return readDiscoveryAt(file);
}
function readManagedHubDiscovery({ file = defaultManagedDiscoveryFile() } = {}) {
  return readDiscoveryAt(file);
}
function readBootLockFile(file) {
  try {
    const parsed = JSON.parse(readFileSync3(file, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}
function isLockHolderValid(holder) {
  if (!holder || typeof holder !== "object" || Array.isArray(holder)) return false;
  if (!Number.isInteger(holder.pid) || holder.pid <= 0) return false;
  if (!Number.isFinite(holder.createdAtMs)) return false;
  return true;
}
function isHolderStale(holder, nowMs, staleMs) {
  if (holder === null || !isLockHolderValid(holder)) return true;
  if (isPidAlive(holder.pid) === false) return true;
  return nowMs - holder.createdAtMs >= staleMs;
}
function pruneOrphanQuarantines(file) {
  try {
    const dir = dirname2(file);
    const prefix = `${basename2(file)}.stale-`;
    for (const name of readdirSync2(dir)) {
      if (!name.startsWith(prefix)) continue;
      const rest = name.slice(prefix.length);
      const pidMatch = /^(\d+)-/.exec(rest);
      if (!pidMatch) continue;
      const ownerPid = Number(pidMatch[1]);
      if (isPidAlive(ownerPid) === false) {
        try {
          rmSync2(join4(dir, name), { force: true });
        } catch {
        }
      }
    }
  } catch {
  }
}
function tryStealStaleLock(file, expectedHolder, pid, token, attempt, nowMs, staleMs) {
  pruneOrphanQuarantines(file);
  const quarantine = `${file}.stale-${pid}-${token}-${attempt}`;
  try {
    renameSync2(file, quarantine);
  } catch (err) {
    return err?.code === "ENOENT";
  }
  const actual = readBootLockFile(quarantine);
  const sameHolder = expectedHolder === null && actual === null || !isLockHolderValid(expectedHolder) && !isLockHolderValid(actual) || expectedHolder !== null && actual !== null && actual.pid === expectedHolder.pid && actual.token === expectedHolder.token && actual.createdAtMs === expectedHolder.createdAtMs;
  if (!sameHolder && !isHolderStale(actual, nowMs, staleMs)) {
    try {
      const raw = readFileSync3(quarantine);
      writeFileSync3(file, raw, { flag: "wx", mode: 384 });
    } catch (err) {
      if (err?.code !== "EEXIST") {
        try {
          renameSync2(quarantine, file);
        } catch {
        }
      }
    } finally {
      try {
        rmSync2(quarantine, { force: true });
      } catch {
      }
    }
    return false;
  }
  try {
    rmSync2(quarantine, { force: true });
  } catch {
  }
  return true;
}
function acquireBootLock({ file = defaultHubBootLockFile(), staleMs = 135e3, pid = process.pid, now = Date.now } = {}) {
  if (!Number.isInteger(pid) || pid <= 0) {
    throw new Error("boot lock pid must be a positive integer");
  }
  const token = randomBytes(12).toString("hex");
  try {
    mkdirSync3(dirname2(file), { recursive: true, mode: 448 });
  } catch {
  }
  const maxAttempts = 5;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const createdAtMs = now();
    const payload = JSON.stringify({
      pid,
      startedAt: new Date(createdAtMs).toISOString(),
      createdAtMs,
      token
    }, null, 2) + "\n";
    try {
      writeFileSync3(file, payload, { flag: "wx", mode: 384 });
      return {
        acquired: true,
        file,
        pid,
        token,
        release: () => releaseBootLock({ file, pid, token })
      };
    } catch (err) {
      if (err?.code !== "EEXIST") throw err;
    }
    const holder = readBootLockFile(file);
    const checkNowMs = now();
    if (isHolderStale(holder, checkNowMs, staleMs)) {
      if (tryStealStaleLock(file, holder, pid, token, attempt, checkNowMs, staleMs)) {
        continue;
      }
      return { acquired: false, holder: readBootLockFile(file) };
    }
    return { acquired: false, holder };
  }
  return { acquired: false, holder: readBootLockFile(file) };
}
function releaseBootLock(lock) {
  try {
    if (!lock || typeof lock !== "object" || typeof lock.file !== "string") return false;
    let current;
    try {
      current = JSON.parse(readFileSync3(lock.file, "utf8"));
    } catch {
      return false;
    }
    if (!current || typeof current !== "object" || Array.isArray(current)) return false;
    const tokenMatch = typeof lock.token === "string" && lock.token !== "" && current.token === lock.token;
    const pidMatch = (typeof lock.token !== "string" || lock.token === "") && Number.isInteger(lock.pid) && lock.pid > 0 && current.pid === lock.pid;
    if (!tokenMatch && !pidMatch) return false;
    rmSync2(lock.file, { force: true });
    return true;
  } catch {
    return false;
  }
}

// src/hub-launcher.mjs
import { spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync as existsSync3, fstatSync, mkdirSync as mkdirSync4, openSync, readFileSync as readFileSync5, readSync, statSync as statSync2, truncateSync } from "node:fs";
import { dirname as dirname4, join as join6 } from "node:path";

// src/win-spawn.mjs
import { accessSync, constants, existsSync as existsSync2, readFileSync as readFileSync4, statSync } from "node:fs";
import { delimiter, dirname as dirname3, extname, isAbsolute, join as join5, resolve } from "node:path";
var DEFAULT_PATHEXT = ".COM;.EXE;.BAT;.CMD";
var SHELL_EXTENSIONS = /* @__PURE__ */ new Set([".cmd", ".bat"]);
var SCRIPT_EXTENSIONS = /* @__PURE__ */ new Set([".js", ".mjs", ".cjs"]);
function isWin(platform) {
  return platform === "win32";
}
function pathExtList(env) {
  const raw = String(env?.PATHEXT ?? "").trim() || DEFAULT_PATHEXT;
  const out = [];
  for (const piece of raw.split(";")) {
    const ext = piece.trim().toLowerCase();
    if (!ext) continue;
    out.push(ext.startsWith(".") ? ext : `.${ext}`);
  }
  for (const ext of [".com", ".exe"]) if (!out.includes(ext)) out.push(ext);
  return out;
}
function pathDirs(env) {
  const raw = String(env?.PATH ?? env?.Path ?? "");
  return raw.split(delimiter).map((d) => d.trim().replace(/^"|"$/g, "")).filter(Boolean);
}
function isFile(p) {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}
function isExecutableFile(p) {
  if (!isFile(p)) return false;
  try {
    accessSync(p, constants.X_OK);
    return true;
  } catch {
    try {
      return (statSync(p).mode & 73) !== 0;
    } catch {
      return false;
    }
  }
}
function resolveExecutable(cmd, { env = process.env, platform = process.platform, cwd } = {}) {
  const raw = String(cmd ?? "").trim();
  if (!raw) return null;
  const name = raw.replace(/^"(.*)"$/, "$1");
  if (!name) return null;
  const win = isWin(platform);
  const exts = win ? pathExtList(env) : [];
  const nameExt = extname(name).toLowerCase();
  const hasExecExt = win && nameExt !== "" && exts.includes(nameExt);
  const probe = (base) => {
    if (!win) return isExecutableFile(base) ? base : null;
    if (hasExecExt) return isFile(base) ? base : null;
    for (const ext of exts) {
      const candidate = base + ext;
      if (isFile(candidate)) return candidate;
    }
    return isFile(base) ? base : null;
  };
  const hasSeparator = /[\\/]/.test(name) || isAbsolute(name);
  if (hasSeparator) {
    const base = isAbsolute(name) ? name : resolve(cwd ?? process.cwd(), name);
    return probe(base);
  }
  for (const dir of pathDirs(env)) {
    const hit = probe(join5(dir, name));
    if (hit) return hit;
  }
  return null;
}
function normalizeShimPath(p) {
  return p.replace(/[\\/]+/g, process.platform === "win32" ? "\\" : "/");
}
function unwrapCmdShim(cmdPath) {
  const file = String(cmdPath ?? "");
  if (!file) return null;
  let text2;
  try {
    text2 = readFileSync4(file, "utf8");
  } catch {
    return null;
  }
  if (text2.includes("\0")) return null;
  if (/(?:^|[(&\s])@?\s*set\s+"?NODE_PATH=/im.test(text2)) return null;
  const shimDir = dirname3(resolve(file));
  const resolveTarget = (captured) => {
    let p = captured.trim().replace(/^"|"$/g, "");
    if (!p) return null;
    p = p.replace(/%~dp0[\\/]?/gi, "").replace(/%dp0%[\\/]?/gi, "");
    if (!p) return null;
    const abs = isAbsolute(p) ? p : join5(shimDir, normalizeShimPath(p));
    const normalized = resolve(abs);
    return isFile(normalized) ? normalized : null;
  };
  const marker = /^[#@]?\s*cmd-shim-target=(.+)$/m.exec(text2);
  if (marker) {
    const hit = resolveTarget(marker[1]);
    if (hit && SCRIPT_EXTENSIONS.has(extname(hit).toLowerCase())) return { script: hit, extraArgs: [] };
  }
  const tokenRe = /"([^"]*%(?:~)?dp0%?[^"]*)"/gi;
  let m;
  while ((m = tokenRe.exec(text2)) !== null) {
    const hit = resolveTarget(m[1]);
    if (!hit) continue;
    if (!SCRIPT_EXTENSIONS.has(extname(hit).toLowerCase())) continue;
    const lineEnd = text2.indexOf("\n", m.index);
    const restOfLine = text2.slice(m.index + m[0].length, lineEnd >= 0 ? lineEnd : text2.length).replace(/\r$/, "");
    const beforeStar = restOfLine.split("%*")[0].trim();
    const extraArgs = [];
    if (beforeStar) {
      if (/[%!<>&|^]/.test(beforeStar)) return null;
      const argRe = /"([^"]*)"|'([^']*)'|([^\s]+)/g;
      let am;
      while ((am = argRe.exec(beforeStar)) !== null) {
        extraArgs.push(am[1] ?? am[2] ?? am[3]);
      }
    }
    return { script: hit, extraArgs };
  }
  return null;
}
function quoteCmdArg(value) {
  let a = String(value).replace(/[\r\n]+/g, " ");
  a = a.replace(/(\\*)"/g, '$1$1\\"');
  a = a.replace(/(\\+)$/, "$1$1");
  a = `"${a}"`;
  a = a.replace(/([()%!^"<>&|])/g, "^$1");
  a = a.replace(/([()%!^"<>&|])/g, "^$1");
  return a;
}
function quoteCmdTarget(target) {
  const s = String(target).replace(/[\r\n]+/g, "");
  if (s.includes('"')) {
    throw new Error(`refusing to run cmd.exe target containing double quote: ${s}`);
  }
  return `"${s}"`;
}
function prepareSpawnSpec(cmd, args = [], options = {}, { platform = process.platform, env } = {}) {
  const effEnv = env ?? process.env;
  const effPlatform = platform;
  const list = Array.isArray(args) ? args.map((a) => String(a)) : [];
  const base = { ...options, windowsHide: options.windowsHide === false ? false : true };
  const direct = (command) => ({ command, args: list, options: base });
  if (!isWin(effPlatform)) return direct(cmd);
  const resolved = resolveExecutable(cmd, { env: effEnv, platform: effPlatform, cwd: base.cwd });
  const target = resolved ?? String(cmd);
  const ext = extname(target).toLowerCase();
  if (!SHELL_EXTENSIONS.has(ext)) return direct(target);
  const shim = unwrapCmdShim(target);
  if (shim) {
    return {
      command: process.execPath,
      args: [shim.script, ...shim.extraArgs, ...list],
      options: base
    };
  }
  const comSpec = String(effEnv?.ComSpec ?? process.env.ComSpec ?? "").trim() || "cmd.exe";
  const line = [quoteCmdTarget(target), ...list.map(quoteCmdArg)].join(" ");
  return {
    command: comSpec,
    args: ["/d", "/s", "/c", `"${line}"`],
    options: { ...base, windowsVerbatimArguments: true }
  };
}

// src/hub-launcher.mjs
var POLL_MS = 120;
var PING_PATH = "/_dsh/dsh-crew/ping";
var inFlightBoots = /* @__PURE__ */ new Map();
var MAX_LOG_BYTES = 256 * 1024;
var SCAN_OVERLAP_BYTES = 256;
var REDACT_LOOKBACK_BYTES = 4096;
var AUTH_REJECT_GRACE_MS = 2e3;
var defaultSleep = (ms) => new Promise((resolve5) => setTimeout(resolve5, ms));
function redactLogText(text2) {
  if (typeof text2 !== "string" || text2 === "") return "";
  return text2.replace(/([a-z][a-z0-9+.-]*:\/\/[^:\s"'<>`/@]+:)[^\s"'<>`/@]+@/gi, "$1<redacted>@").replace(/([?&](?:token|access_token|api_key|key|secret|auth)=)[^\s"'<>`&]+/gi, "$1<redacted>").replace(/(\bAuthorization\s*:\s*Bearer\s+)[^\s"'<>`]+/gi, "$1<redacted>").replace(/(\bBearer\s+)[^\s"'<>`]+/gi, "$1<redacted>");
}
function captureLogAnchor(logFile, size) {
  let fd = null;
  try {
    fd = openSync(logFile, "r");
    const st = fstatSync(fd);
    const actualSize = Math.min(st.size, Math.max(0, size));
    const headLen = Math.min(SCAN_OVERLAP_BYTES, actualSize);
    const head = Buffer.alloc(headLen);
    const headRead = headLen > 0 ? readSync(fd, head, 0, headLen, 0) : 0;
    let tailOffset = 0;
    let tail = null;
    if (actualSize > SCAN_OVERLAP_BYTES) {
      tailOffset = actualSize - SCAN_OVERLAP_BYTES;
      const tailBuf = Buffer.alloc(SCAN_OVERLAP_BYTES);
      const tailRead = readSync(fd, tailBuf, 0, SCAN_OVERLAP_BYTES, tailOffset);
      tail = tailBuf.subarray(0, tailRead);
    }
    return {
      dev: Number(st.dev ?? 0),
      ino: Number(st.ino ?? 0),
      head: head.subarray(0, headRead),
      tailOffset,
      tail
    };
  } catch {
    return null;
  } finally {
    if (fd !== null) try {
      closeSync(fd);
    } catch {
    }
  }
}
function logAnchorMatches(logFile, anchor) {
  if (!anchor) return true;
  let fd = null;
  try {
    fd = openSync(logFile, "r");
    const st = fstatSync(fd);
    if (anchor.ino !== 0 && Number(st.ino ?? 0) !== 0) {
      if (Number(st.ino) !== anchor.ino || Number(st.dev ?? 0) !== anchor.dev) return false;
    }
    if (anchor.head.length > 0) {
      if (st.size < anchor.head.length) return false;
      const buf = Buffer.alloc(anchor.head.length);
      const n = readSync(fd, buf, 0, anchor.head.length, 0);
      if (n !== anchor.head.length || !buf.equals(anchor.head)) return false;
    }
    if (anchor.tail !== null && anchor.tail.length > 0) {
      if (st.size < anchor.tailOffset + anchor.tail.length) return false;
      const buf = Buffer.alloc(anchor.tail.length);
      const n = readSync(fd, buf, 0, anchor.tail.length, anchor.tailOffset);
      if (n !== anchor.tail.length || !buf.equals(anchor.tail)) return false;
    }
    return true;
  } catch {
    return true;
  } finally {
    if (fd !== null) try {
      closeSync(fd);
    } catch {
    }
  }
}
function readLogSlice(logFile, start, maxBytes, fromEnd = false) {
  let fd = null;
  try {
    fd = openSync(logFile, "r");
    const size = fstatSync(fd).size;
    if (!Number.isFinite(size) || size <= 0) return { text: "", bytes: Buffer.alloc(0), size: 0, bytesRead: 0 };
    const limit = Number.isFinite(maxBytes) && maxBytes > 0 ? Math.floor(maxBytes) : 0;
    const floor = fromEnd ? start > 0 && size >= start ? Math.floor(start) : 0 : Math.max(0, Math.floor(start));
    const pos = fromEnd ? Math.max(floor, size - limit) : floor;
    const readLen = Math.min(limit, Math.max(0, size - pos));
    if (readLen <= 0) return { text: "", bytes: Buffer.alloc(0), size, bytesRead: 0 };
    const buffer = Buffer.alloc(readLen);
    const bytesRead = readSync(fd, buffer, 0, readLen, pos);
    const bytes = bytesRead > 0 ? buffer.subarray(0, bytesRead) : Buffer.alloc(0);
    return { text: bytesRead > 0 ? bytes.toString("utf8") : "", bytes, size, bytesRead };
  } catch {
    return null;
  } finally {
    if (fd !== null) try {
      closeSync(fd);
    } catch {
    }
  }
}
function readLogTailSince(logFile, minOffset = 0, maxBytes = 2048) {
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) return "";
  const limit = Math.floor(maxBytes);
  let fd = null;
  try {
    fd = openSync(logFile, "r");
    const size = fstatSync(fd).size;
    if (!Number.isFinite(size) || size <= 0) return "";
    const floor = minOffset > 0 && size >= minOffset ? Math.floor(minOffset) : 0;
    const tailStart = Math.max(floor, size - limit);
    let scanStart = tailStart;
    if (tailStart > floor) {
      const lookbackStart = Math.max(floor, tailStart - REDACT_LOOKBACK_BYTES);
      const lookbackLen = tailStart - lookbackStart;
      if (lookbackLen > 0) {
        const prefixBuf = Buffer.alloc(lookbackLen);
        const prefixRead = readSync(fd, prefixBuf, 0, lookbackLen, lookbackStart);
        const prevNl = prefixBuf.subarray(0, prefixRead).lastIndexOf(10);
        scanStart = prevNl >= 0 ? lookbackStart + prevNl + 1 : lookbackStart;
      }
    }
    const readLen = size - scanStart;
    if (readLen <= 0) return "";
    const buf = Buffer.alloc(readLen);
    const bytesRead = readSync(fd, buf, 0, readLen, scanStart);
    if (bytesRead <= 0) return "";
    const raw = buf.subarray(0, bytesRead).toString("utf8");
    const redacted = redactLogText(raw);
    if (redacted.length <= limit) return redacted;
    const cut = redacted.length - limit;
    const nextNl = redacted.indexOf("\n", cut);
    if (nextNl >= 0 && nextNl + 1 < redacted.length) {
      return redacted.slice(nextNl + 1);
    }
    return redacted.slice(cut);
  } catch {
    return "";
  } finally {
    if (fd !== null) try {
      closeSync(fd);
    } catch {
    }
  }
}
function readLogTail(logFile = defaultManagedHubLogFile(), maxBytes = 2048) {
  return readLogTailSince(logFile, 0, maxBytes);
}
function extractLogOrigin(output) {
  if (typeof output !== "string" || output === "") return null;
  const plain = output.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "");
  const candidates = [];
  for (const line of plain.split(/\r?\n/)) {
    const fromDshWebLine = line.includes("dsh web:");
    for (const match of line.matchAll(/https?:\/\/[^\s"'<>`]+/gi)) {
      const origin = normalizeLoopbackHubUrl(match[0]);
      if (origin !== null) candidates.push({ origin, fromDshWebLine });
    }
  }
  const preferred = candidates.filter((c) => c.fromDshWebLine);
  const list = preferred.length > 0 ? preferred : candidates;
  return list.at(-1) ?? null;
}
async function defaultPingUrl(url) {
  try {
    const base = normalizeLoopbackHubUrl(url);
    if (!base) return null;
    const res = await fetch(`${base}${PING_PATH}`, {
      method: "GET",
      signal: AbortSignal.timeout(2e3)
    });
    if (!res?.ok) return null;
    const body = await res.json();
    if (body?.ok !== true) return null;
    return {
      ok: true,
      draining: Boolean(body?.draining),
      managed: Boolean(body?.managed),
      kind: body?.kind,
      profile: body?.profile
    };
  } catch {
    return null;
  }
}
async function defaultProbePingStatus(origin, timeoutMs = 2e3) {
  try {
    const base = normalizeLoopbackHubUrl(origin);
    if (!base) return null;
    const res = await fetch(`${base}${PING_PATH}`, {
      method: "GET",
      signal: AbortSignal.timeout(timeoutMs)
    });
    return res.status;
  } catch {
    return null;
  }
}
function defaultTerminateChild(child) {
  const pid = child?.pid;
  if (pid === process.pid) return;
  if (!Number.isInteger(pid) || pid <= 0) {
    try {
      child?.kill?.();
    } catch {
    }
    return;
  }
  if (process.platform === "win32") {
    let res = null;
    try {
      res = spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    } catch {
      res = null;
    }
    if (!res || res.error || res.status !== 0) {
      try {
        child?.kill?.();
      } catch {
      }
    }
    return;
  }
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    try {
      child?.kill?.("SIGTERM");
    } catch {
    }
  }
}
function isPlainObject4(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function profileIncludesCrewBundle(pkg) {
  for (const field of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
    const deps = pkg[field];
    if (isPlainObject4(deps) && Object.prototype.hasOwnProperty.call(deps, "dsh-crew-x")) return true;
  }
  for (const field of ["bundleDependencies", "bundledDependencies"]) {
    const bundled = pkg[field];
    if (Array.isArray(bundled) && bundled.includes("dsh-crew-x")) return true;
    if (isPlainObject4(bundled) && Object.prototype.hasOwnProperty.call(bundled, "dsh-crew-x")) return true;
  }
  const dsh = pkg.dsh;
  const bundles = isPlainObject4(dsh) && isPlainObject4(dsh.profile) ? dsh.profile.bundles : void 0;
  if (bundles === void 0 || bundles === null) return false;
  if (typeof bundles === "string") {
    return bundles === "dsh-crew-x" || bundles.startsWith("dsh-crew-x@");
  }
  if (Array.isArray(bundles)) {
    return bundles.some((item) => {
      if (typeof item === "string") return item === "dsh-crew-x" || item.startsWith("dsh-crew-x@");
      if (isPlainObject4(item)) {
        return item.name === "dsh-crew-x" || item.id === "dsh-crew-x" || item.spec === "dsh-crew-x" || item.package === "dsh-crew-x";
      }
      return false;
    });
  }
  if (isPlainObject4(bundles)) return Object.prototype.hasOwnProperty.call(bundles, "dsh-crew-x");
  return true;
}
function readProfilePackage(pkgPath) {
  try {
    const parsed = JSON.parse(readFileSync5(pkgPath, "utf8"));
    return isPlainObject4(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
var VERSION_MISMATCH_RE = /version-mismatch/i;
var VERSION_MISMATCH_HINT = "Diagnosis: local DSH data storage appears to have been upgraded by a newer DSH Desktop version while the global `dsh` CLI is too old (version-mismatch). Upgrade the global CLI to a matching version (e.g. `npm install -g @deepseek-ai/dsh` or `npm install -g @deepseek-ai/dsh@next`) and retry.";
function withLogTail(message, logFile, minOffset = 0, { diagnose = true } = {}) {
  const currentTail = minOffset > 0 ? readLogTailSince(logFile, minOffset) : "";
  const tail = currentTail.trim() !== "" ? currentTail : readLogTail(logFile);
  if (tail.trim() === "") return message;
  const combined = `${message}
${tail}`.trim();
  const diagnosticTail = minOffset > 0 ? currentTail : tail;
  return diagnose && VERSION_MISMATCH_RE.test(diagnosticTail) ? `${combined}
${VERSION_MISMATCH_HINT}` : combined;
}
function hubResult(entry, info, profile, reused) {
  return {
    url: normalizeLoopbackHubUrl(entry?.url) ?? entry.url,
    pid: entry.pid,
    kind: info.kind ?? entry.kind ?? "web-managed",
    profile: info.profile ?? entry.profile ?? profile,
    managed: true,
    reused
  };
}
function entryMatchesBoot(entry, child, exitInfo, bootStartedAtMs = null, expectedProfile = void 0) {
  if (!entry) return false;
  if (expectedProfile !== void 0 && entry.profile !== void 0 && entry.profile !== expectedProfile) {
    return false;
  }
  const childPid = Number.isInteger(child?.pid) && child.pid > 0 ? child.pid : null;
  const pidMatchesChild = childPid !== null && entry.pid === childPid;
  if (!pidMatchesChild && Number.isFinite(bootStartedAtMs)) {
    const updatedMs = typeof entry.updatedAt === "string" ? Date.parse(entry.updatedAt) : Number.NaN;
    if (!Number.isFinite(updatedMs) || updatedMs < bootStartedAtMs - 1e3) return false;
  }
  if (exitInfo !== null && exitInfo.code === 0) return isPidAlive(entry.pid) !== false;
  if (childPid !== null) {
    return pidMatchesChild || exitInfo === null && isPidAlive(entry.pid) === true;
  }
  return isPidAlive(entry.pid) !== false;
}
function ensureManagedWebHub(options = {}) {
  const {
    profile = "web",
    bootTimeoutSec = 60,
    idleShutdownSec = 300,
    dshBin = "dsh",
    env = process.env,
    discoveryFile = defaultManagedDiscoveryFile(),
    lockFile = defaultHubBootLockFile(),
    logFile = defaultManagedHubLogFile(),
    pingUrl,
    probePingStatus,
    terminateChild,
    dshHome,
    spawnImpl = spawn,
    now = Date.now,
    sleep: sleep3
  } = options;
  if (!isValidHubProfile(profile)) {
    return Promise.reject(
      new Error(`Invalid managed web hub profile ${JSON.stringify(profile)}: ${HUB_PROFILE_ERROR}`)
    );
  }
  const effectivePing = typeof pingUrl === "function" ? pingUrl : defaultPingUrl;
  const effectiveTerminateChild = typeof terminateChild === "function" ? terminateChild : defaultTerminateChild;
  const effectiveDshHome = typeof dshHome === "string" && dshHome.trim() !== "" ? dshHome.trim() : resolveDshHome({ env });
  const effectiveSleep = typeof sleep3 === "function" ? sleep3 : defaultSleep;
  const flightKey = `${lockFile}\0${profile}`;
  const existingFlight = inFlightBoots.get(flightKey);
  if (existingFlight) return existingFlight;
  const flight = (async () => {
    const probeManaged = async () => {
      const entry = readManagedHubDiscovery({ file: discoveryFile });
      if (!entry) return { entry: null, info: null };
      if (isPidAlive(entry.pid) === false) return { entry, info: null };
      const info = await effectivePing(entry.url);
      return { entry, info };
    };
    const reusable = ({ entry, info }) => {
      if (!entry || !info || !info.ok || info.draining) return false;
      const advertisedProfile = info.profile ?? entry.profile;
      if (advertisedProfile !== void 0 && advertisedProfile !== profile) return false;
      return true;
    };
    const fast = await probeManaged();
    if (reusable(fast)) return hubResult(fast.entry, fast.info, profile, true);
    const bootLockStaleMs = Math.max(bootTimeoutSec * 1e3 + 15e3, 135e3);
    const deadlineMs = now() + bootTimeoutSec * 1e3;
    let lock = null;
    for (; ; ) {
      lock = acquireBootLock({ file: lockFile, staleMs: bootLockStaleMs, now });
      if (lock.acquired) break;
      const peer = await probeManaged();
      if (reusable(peer)) return hubResult(peer.entry, peer.info, profile, true);
      if (now() >= deadlineMs) {
        throw new Error(
          withLogTail(`Timed out waiting for managed web hub boot lock (${bootTimeoutSec}s)`, logFile, 0, { diagnose: false })
        );
      }
      await effectiveSleep(POLL_MS);
    }
    let child = null;
    let handedOff = false;
    let logFd = null;
    let spawnError = null;
    let exitInfo = null;
    const onError = (err) => {
      spawnError = spawnError ?? err;
    };
    const onExit = (code, signal) => {
      exitInfo = exitInfo ?? { code, signal };
    };
    try {
      const doubleCheck = await probeManaged();
      if (reusable(doubleCheck)) return hubResult(doubleCheck.entry, doubleCheck.info, profile, true);
      const pkgPath = join6(effectiveDshHome, "profiles", String(profile), "package.json");
      const profilePkg = readProfilePackage(pkgPath);
      if (profilePkg !== null && !profileIncludesCrewBundle(profilePkg)) {
        throw new Error(`Managed web hub profile "${profile}" (${pkgPath}) does not include dsh-crew-x`);
      }
      mkdirSync4(dirname4(logFile), { recursive: true, mode: 448 });
      try {
        if (existsSync3(logFile) && statSync2(logFile).size > MAX_LOG_BYTES) truncateSync(logFile, 0);
      } catch {
      }
      logFd = openSync(logFile, "a", 384);
      let logStartOffset = fstatSync(logFd).size;
      let logAnchor = logStartOffset > 0 ? captureLogAnchor(logFile, logStartOffset) : null;
      const childEnv = {
        ...env,
        DSHPLUGIN_CREW_MANAGED_HUB: "1",
        DSHPLUGIN_CREW_HUB_PROFILE: String(profile),
        DSHPLUGIN_CREW_IDLE_SHUTDOWN_SEC: String(idleShutdownSec)
      };
      const bootStartedAtMs = now();
      const spec = prepareSpawnSpec(
        dshBin || "dsh",
        ["--profile", String(profile), "--no-open", "--port", "0"],
        { detached: true, windowsHide: true, stdio: ["ignore", logFd, logFd], env: childEnv },
        { env }
      );
      try {
        child = spawnImpl(spec.command, spec.args, spec.options);
        child?.unref?.();
      } catch (err) {
        throw new Error(
          withLogTail(`Failed to spawn managed web hub: ${err?.message ?? err}`, logFile, logStartOffset),
          { cause: err }
        );
      } finally {
        try {
          closeSync(logFd);
        } catch {
        }
        logFd = null;
      }
      if (typeof child?.on === "function") {
        child.on("error", onError);
        child.on("exit", onExit);
      }
      let logCursor = logStartOffset;
      let latchedOrigin = null;
      let authReject = null;
      for (; ; ) {
        if (spawnError) {
          throw new Error(
            withLogTail(`Failed to spawn managed web hub: ${spawnError.message ?? spawnError}`, logFile, logStartOffset)
          );
        }
        if (exitInfo !== null && (exitInfo.code !== 0 || exitInfo.signal != null)) {
          const how = exitInfo.signal != null ? `signal ${exitInfo.signal}` : `exit code ${exitInfo.code}`;
          throw new Error(withLogTail(`Managed web hub exited before becoming ready (${how})`, logFile, logStartOffset));
        }
        const entry = readManagedHubDiscovery({ file: discoveryFile });
        if (entry) {
          if (entryMatchesBoot(entry, child, exitInfo, bootStartedAtMs, profile)) {
            const info = await effectivePing(entry.url);
            if (info && info.ok && !info.draining && (info.profile === void 0 || info.profile === profile)) {
              handedOff = true;
              return hubResult(entry, info, profile, false);
            }
          }
          if (exitInfo !== null && exitInfo.code === 0) {
            throw new Error(withLogTail("Managed web hub exited with code 0 before becoming ready", logFile, logStartOffset));
          }
        } else if (exitInfo !== null && exitInfo.code === 0) {
          throw new Error(withLogTail("Managed web hub exited with code 0 before becoming ready", logFile, logStartOffset));
        }
        if (!latchedOrigin?.fromDshWebLine) {
          let start = logCursor;
          let slice = readLogSlice(logFile, start, MAX_LOG_BYTES);
          const rotated = Boolean(slice) && (slice.size < logCursor || logAnchor !== null && !logAnchorMatches(logFile, logAnchor));
          if (rotated && slice) {
            logStartOffset = 0;
            logCursor = 0;
            latchedOrigin = null;
            authReject = null;
            logAnchor = null;
            start = 0;
            slice = slice.size > 0 ? readLogSlice(logFile, 0, MAX_LOG_BYTES) : slice;
          }
          if (slice && slice.size > logCursor && slice.bytesRead > 0) {
            if (slice.size > 0 && (logAnchor === null || logAnchor.tail === null && slice.size > SCAN_OVERLAP_BYTES)) {
              logAnchor = captureLogAnchor(logFile, slice.size);
            }
            const lastNewline = slice.bytes.lastIndexOf(10);
            if (lastNewline >= 0) {
              const completeBytes = slice.bytes.subarray(0, lastNewline + 1);
              logCursor = Math.min(slice.size, start + lastNewline + 1);
              const candidate = extractLogOrigin(completeBytes.toString("utf8"));
              if (candidate && (candidate.fromDshWebLine || !latchedOrigin?.fromDshWebLine)) {
                latchedOrigin = candidate;
              }
            } else if (slice.bytesRead === MAX_LOG_BYTES) {
              logCursor = Math.min(slice.size, start + Math.max(1, slice.bytesRead - SCAN_OVERLAP_BYTES));
            }
          }
        }
        if (latchedOrigin) {
          const { origin: logOrigin, fromDshWebLine } = latchedOrigin;
          let status = null;
          if (typeof probePingStatus === "function") {
            const probed = await probePingStatus(logOrigin);
            status = isPlainObject4(probed) ? probed.status : probed;
          } else if (typeof pingUrl !== "function") {
            const probeTimeoutMs = Math.min(2e3, Math.max(250, deadlineMs - now()));
            status = await defaultProbePingStatus(logOrigin, probeTimeoutMs);
          } else {
            const info = await effectivePing(logOrigin);
            status = isPlainObject4(info) ? info.status : null;
          }
          if (status === 404 && fromDshWebLine) {
            throw new Error(
              withLogTail(
                `Managed web hub at ${logOrigin} returned HTTP 404 on ${PING_PATH}; profile "${profile}" does not appear to include dsh-crew-x`,
                logFile,
                logStartOffset
              )
            );
          }
          if ((status === 401 || status === 403) && fromDshWebLine) {
            const sampleMs = now();
            authReject = authReject?.origin === logOrigin ? { origin: logOrigin, streak: authReject.streak + 1, sinceMs: authReject.sinceMs } : { origin: logOrigin, streak: 1, sinceMs: sampleMs };
            if (authReject.streak >= 2 && sampleMs - authReject.sinceMs >= AUTH_REJECT_GRACE_MS) {
              throw new Error(
                withLogTail(
                  `Managed web hub at ${logOrigin} returned HTTP ${status} on ${PING_PATH}; profile "${profile}" rejected auth or appears to run an older or incompatible dsh-crew-x (upgrade dsh-crew-x in that profile)`,
                  logFile,
                  logStartOffset
                )
              );
            }
          } else {
            authReject = null;
          }
        } else {
          authReject = null;
        }
        if (now() >= deadlineMs) {
          throw new Error(
            withLogTail(`Timed out after ${bootTimeoutSec}s waiting for the managed web hub to become ready`, logFile, logStartOffset)
          );
        }
        await effectiveSleep(POLL_MS);
      }
    } finally {
      if (typeof child?.removeListener === "function") {
        try {
          child.removeListener("error", onError);
        } catch {
        }
        try {
          child.removeListener("exit", onExit);
        } catch {
        }
      }
      if (logFd !== null) {
        try {
          closeSync(logFd);
        } catch {
        }
      }
      if (child && !handedOff && exitInfo === null) {
        try {
          await effectiveTerminateChild(child);
        } catch {
        }
      }
      try {
        lock?.release?.();
      } catch {
      }
    }
  })().finally(() => {
    if (inFlightBoots.get(flightKey) === flight) inFlightBoots.delete(flightKey);
  });
  inFlightBoots.set(flightKey, flight);
  return flight;
}

// src/hub-client.mjs
var POSITIVE_PROBE_TTL_MS = 1e4;
var NEGATIVE_PROBE_TTL_MS = 1e3;
var PING_TIMEOUT_MS = 2e3;
var PING_RETRY_DELAY_MS = 250;
var MAX_PROBE_DIAGNOSTICS = 20;
var GET_RETRY_DELAYS_MS = [250, 750, 1500];
var HUB_PING_PATH = "/_dsh/dsh-crew/ping";
var sleep2 = (ms) => new Promise((resolve5) => {
  setTimeout(resolve5, ms);
});
function stripTrailingSlash(url) {
  return typeof url === "string" ? url.trim().replace(/\/+$/, "") : "";
}
var DEFAULT_HUB_URL = stripTrailingSlash(GLOBAL_CONFIG_DEFAULTS?.hub_url ?? "") || "http://127.0.0.1:3080";
function redactHubUrl(url) {
  if (typeof url !== "string" || url.trim() === "") return null;
  try {
    const parsed = new URL(url.trim());
    parsed.username = "";
    parsed.password = "";
    parsed.search = "";
    parsed.hash = "";
    const formatted = parsed.pathname === "/" ? parsed.origin : `${parsed.origin}${parsed.pathname}`;
    return stripTrailingSlash(formatted) || null;
  } catch {
    return null;
  }
}
function normalizePinnedUrl(raw) {
  const cleaned = stripTrailingSlash(raw);
  if (cleaned === "") {
    throw new Error("hub.forBase requires a non-empty hub URL");
  }
  let parsed;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new Error(`hub.forBase requires a valid http(s) URL, got ${JSON.stringify(String(raw))}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`hub.forBase requires an http(s) URL, got ${JSON.stringify(cleaned)}`);
  }
  return cleaned;
}
function isConnRefused(err) {
  if (!err) return false;
  if (err.code === "ECONNREFUSED" || err.cause?.code === "ECONNREFUSED") return true;
  const agg = err.cause?.errors;
  return Array.isArray(agg) && agg.length > 0 && agg.every((e) => e?.code === "ECONNREFUSED");
}
function httpProbeErrorReason(status) {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  return "http_error";
}
function redactProbeText(value) {
  return redactLogText(String(value ?? "")).replace(/\b(Bearer)\s+[^\s"'<>`]+/gi, "$1 <redacted>").replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, "$1<redacted>@").replace(/([?&](?:token|access_token|api_key|key|secret|auth)=)[^\s"'<>`&]+/gi, "$1<redacted>");
}
function redactProbeUrl(url) {
  const redacted = redactHubUrl(url);
  if (redacted !== null) return redacted;
  if (typeof url === "string" && url.trim() !== "") return redactProbeText(url.trim());
  return null;
}
function probeErrorDetail(body, raw, fallback = "") {
  if (body && typeof body === "object") {
    if (body.error !== void 0 && body.error !== null) return String(body.error);
    if (body.message !== void 0 && body.message !== null) return String(body.message);
  }
  if (typeof raw === "string" && raw.slice(0, 200) !== "") return raw.slice(0, 200);
  return String(fallback ?? "");
}
function isTransientTransportError(err) {
  if (!err) return false;
  const codes = /* @__PURE__ */ new Set();
  if (typeof err.code === "string") codes.add(err.code);
  if (typeof err.cause?.code === "string") codes.add(err.cause.code);
  if (err.cause?.name === "TimeoutError" || err.name === "TimeoutError") codes.add("TimeoutError");
  if (Array.isArray(err.cause?.errors)) {
    for (const inner of err.cause.errors) {
      if (typeof inner?.code === "string") codes.add(inner.code);
      if (inner?.name === "TimeoutError") codes.add("TimeoutError");
    }
  }
  return codes.has("TimeoutError") || codes.has("ECONNRESET") || codes.has("UND_ERR_SOCKET") || codes.has("EPIPE");
}
function isOwnTimeoutAbort(err, callerSignal) {
  if (!err) return false;
  if (callerSignal?.aborted) return false;
  if (err.name === "AbortError" || err.code === "ABORT_ERR") return true;
  if (err.cause?.name === "AbortError" || err.cause?.code === "ABORT_ERR") return true;
  return err.name === "TimeoutError" || err.cause?.name === "TimeoutError";
}
function isIdempotentMethod(method) {
  if (method === void 0 || method === null) return true;
  return String(method).toUpperCase() === "GET";
}
function normalizeClientHubUrl(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  try {
    const parsed = new URL(trimmed);
    const bare = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (bare === "0.0.0.0" || bare === "::") return null;
  } catch {
    return null;
  }
  return normalizeLoopbackHubUrl(trimmed);
}
function resolveHubCandidates({ env, config: config2, discovery } = {}) {
  const envRaw = pluginEnv("CREW_HUB", env ? { env } : void 0);
  if (typeof envRaw === "string" && envRaw.trim() !== "") {
    const cleaned = normalizeClientHubUrl(envRaw);
    return cleaned ? [cleaned] : [];
  }
  let cfg = config2;
  if (cfg === void 0) {
    try {
      cfg = readGlobalConfig();
    } catch {
      cfg = null;
    }
  }
  const configUrl = normalizeClientHubUrl(cfg?.hub_url ?? "") ?? "";
  let disc = discovery;
  if (disc === void 0) {
    try {
      disc = readHubDiscovery();
    } catch {
      disc = null;
    }
  }
  let pidAlive = false;
  if (disc) {
    try {
      pidAlive = isPidAlive(disc.pid) !== false;
    } catch {
      pidAlive = false;
    }
  }
  const discUrl = pidAlive ? stripTrailingSlash(normalizeLoopbackHubUrl(disc.url) ?? "") : null;
  const rawList = configUrl !== "" && configUrl !== DEFAULT_HUB_URL ? [configUrl, discUrl] : [discUrl, configUrl || DEFAULT_HUB_URL];
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const item of rawList) {
    if (!item || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}
function isHubShuttingDownError(err) {
  return Number(err?.status) === 503 && err?.code === "HUB_SHUTTING_DOWN";
}
async function withDrainingRetryUsing(reset, resolveTarget, fn) {
  const first = await resolveTarget();
  try {
    return await fn(first);
  } catch (err) {
    if (!isHubShuttingDownError(err)) throw err;
    try {
      reset();
    } catch {
    }
    const next = await resolveTarget();
    if (!next) throw err;
    return fn(next);
  }
}
function createHubClient({
  readConfig = readGlobalConfig,
  readDiscovery = readHubDiscovery,
  readManagedDiscovery = readManagedHubDiscovery,
  env,
  fetchImpl = fetch
} = {}) {
  let activeBase = null;
  let lastProbe = { at: 0, ok: false, base: null, candidatesKey: null };
  let inFlightProbe = null;
  let stateEpoch = 0;
  let probeSeq = 0;
  let diagSeq = 0;
  let lastProbeDiagnostics = [];
  const safeRead = (fn) => {
    try {
      return fn();
    } catch {
      return null;
    }
  };
  const formatDiagnostic = (diagnostic) => {
    const rawStatus = diagnostic.status;
    const status = rawStatus === null || rawStatus === void 0 ? null : Number.isFinite(Number(rawStatus)) ? Number(rawStatus) : null;
    return {
      url: redactProbeUrl(diagnostic.url),
      status,
      reason: String(diagnostic.reason),
      detail: redactProbeText(diagnostic.detail)
    };
  };
  const createDiagRound = () => {
    const seq = ++diagSeq;
    const entries = [];
    return {
      record(diagnostic) {
        entries.push(formatDiagnostic(diagnostic));
        if (entries.length > MAX_PROBE_DIAGNOSTICS) entries.splice(0, entries.length - MAX_PROBE_DIAGNOSTICS);
        if (seq === diagSeq) lastProbeDiagnostics = entries.slice();
      },
      clear() {
        entries.length = 0;
        if (seq === diagSeq) lastProbeDiagnostics = [];
      },
      get length() {
        return entries.length;
      },
      snapshot() {
        return entries.map((d) => ({ ...d }));
      }
    };
  };
  const clearProbeDiagnostics = () => {
    diagSeq += 1;
    lastProbeDiagnostics = [];
  };
  const defaultDiagSink = {
    record(diagnostic) {
      lastProbeDiagnostics.push(formatDiagnostic(diagnostic));
      if (lastProbeDiagnostics.length > MAX_PROBE_DIAGNOSTICS) {
        lastProbeDiagnostics = lastProbeDiagnostics.slice(-MAX_PROBE_DIAGNOSTICS);
      }
    },
    clear() {
      lastProbeDiagnostics = [];
    }
  };
  const getLastProbeDiagnostics2 = () => lastProbeDiagnostics.map((d) => ({ ...d }));
  const getCandidates = () => resolveHubCandidates({
    env,
    config: safeRead(readConfig),
    discovery: safeRead(readDiscovery)
  });
  const pingOnce = async (base) => {
    const res = await fetchImpl(`${base}${HUB_PING_PATH}`, { signal: AbortSignal.timeout(PING_TIMEOUT_MS) });
    let raw = "";
    let body = null;
    let parseError = null;
    let haveRaw = false;
    if (typeof res?.text === "function") {
      try {
        const text2 = await res.text();
        raw = typeof text2 === "string" ? text2 : String(text2 ?? "");
        haveRaw = true;
      } catch (err) {
        parseError = err;
      }
    } else if (typeof res?.json === "function") {
      try {
        body = await res.json();
        raw = body === void 0 || body === null ? "" : JSON.stringify(body);
        haveRaw = true;
      } catch (err) {
        parseError = err;
      }
    }
    if (haveRaw && parseError === null) {
      if (raw.trim() === "") {
        body = null;
      } else {
        try {
          body = JSON.parse(raw);
        } catch (err) {
          parseError = err;
          body = null;
        }
      }
    }
    return { res, body, raw, parseError };
  };
  const pingWithRetry = async (base) => {
    const failed = (error2) => ({ res: null, body: null, raw: "", parseError: null, error: error2 });
    try {
      return await pingOnce(base);
    } catch (err) {
      if (isConnRefused(err) || !isTransientTransportError(err)) return failed(err);
      await sleep2(PING_RETRY_DELAY_MS);
      try {
        return await pingOnce(base);
      } catch (retryErr) {
        return failed(retryErr);
      }
    }
  };
  async function probeBaseInfo2(base, diagSink = null) {
    const diag = diagSink ?? defaultDiagSink;
    const baseUrl = stripTrailingSlash(base);
    if (baseUrl === "") return null;
    const answer = await pingWithRetry(baseUrl);
    if (!answer.res) {
      const err = answer.error ?? new Error("hub probe failed");
      diag.record({
        url: baseUrl,
        status: null,
        reason: isConnRefused(err) ? "connection_refused" : "transport_error",
        detail: err?.message ?? String(err)
      });
      return null;
    }
    const { res, body, raw, parseError } = answer;
    const rawStatus = Number(res.status);
    const hasStatus = Number.isFinite(rawStatus) && rawStatus > 0;
    const status = hasStatus ? rawStatus : 200;
    if (!res?.ok || hasStatus && rawStatus !== 200) {
      diag.record({
        url: baseUrl,
        status,
        reason: httpProbeErrorReason(status),
        detail: probeErrorDetail(body, raw ?? "")
      });
      return null;
    }
    if (parseError || body?.service !== "dsh-crew-hub") {
      diag.record({
        url: baseUrl,
        status,
        reason: parseError ? "invalid_json" : "non_hub_service",
        detail: probeErrorDetail(body, raw ?? "", parseError?.message ?? "")
      });
      return null;
    }
    if (body?.draining) {
      diag.record({
        url: baseUrl,
        status,
        reason: "draining",
        detail: "hub is draining (shutting down)"
      });
    } else {
      diag.clear();
    }
    return {
      ok: true,
      url: baseUrl,
      managed: Boolean(body?.managed),
      draining: Boolean(body?.draining),
      kind: body?.kind ?? (body?.managed ? "web-managed" : null),
      profile: body?.profile ?? null
    };
  }
  async function pingBase2(base, diagSink = null) {
    const info = await probeBaseInfo2(base, diagSink);
    return Boolean(info && info.ok && !info.draining);
  }
  async function hubAvailable2({ force = false } = {}) {
    const now = Date.now();
    const candidates = getCandidates();
    const candidatesKey = candidates.join("|");
    if (!force) {
      if (lastProbe.ok && activeBase && lastProbe.base === activeBase && candidatesKey === lastProbe.candidatesKey && now - lastProbe.at < POSITIVE_PROBE_TTL_MS) {
        return true;
      }
      if (!lastProbe.ok && candidatesKey === lastProbe.candidatesKey && now - lastProbe.at < NEGATIVE_PROBE_TTL_MS) {
        return false;
      }
    }
    if (inFlightProbe && inFlightProbe.candidatesKey === candidatesKey && inFlightProbe.startedEpoch === stateEpoch) {
      return inFlightProbe.promise;
    }
    const epochAtStart = stateEpoch;
    const seqAtStart = ++probeSeq;
    const entry = { candidatesKey, startedEpoch: epochAtStart, promise: null };
    const runProbe = async () => {
      const diag = createDiagRound();
      for (const candidate of candidates) {
        if (await pingBase2(candidate, diag)) {
          if (stateEpoch === epochAtStart && probeSeq === seqAtStart) {
            activeBase = candidate;
            lastProbe = { at: Date.now(), ok: true, base: candidate, candidatesKey };
          }
          diag.clear();
          return true;
        }
      }
      if (stateEpoch === epochAtStart && probeSeq === seqAtStart) {
        activeBase = null;
        lastProbe = { at: Date.now(), ok: false, base: null, candidatesKey };
      }
      return false;
    };
    entry.promise = runProbe().finally(() => {
      if (inFlightProbe === entry) inFlightProbe = null;
    });
    inFlightProbe = entry;
    return entry.promise;
  }
  const MAX_POLL_SLICE_SECONDS2 = 60;
  const attemptAgainst = async (targetBase, { path, restInit, timeoutMs, retryable, callerSignal }) => {
    const makeFetchInit = () => {
      const timeoutSignal = Number.isFinite(timeoutMs) && timeoutMs > 0 ? AbortSignal.timeout(timeoutMs) : null;
      const signal = restInit.signal && timeoutSignal && typeof AbortSignal.any === "function" ? AbortSignal.any([restInit.signal, timeoutSignal]) : restInit.signal ?? timeoutSignal ?? void 0;
      return signal ? { ...restInit, signal } : { ...restInit };
    };
    let lastErr = null;
    for (let attempt = 0; attempt <= GET_RETRY_DELAYS_MS.length; attempt += 1) {
      if (callerSignal?.aborted) throw lastErr ?? new Error("request aborted by caller");
      try {
        return await fetchImpl(`${targetBase}/_dsh/dsh-crew${path}`, makeFetchInit());
      } catch (err) {
        lastErr = err;
        const transient = !isConnRefused(err) && (isTransientTransportError(err) || isOwnTimeoutAbort(err, callerSignal));
        if (!retryable || !transient) throw err;
        if (attempt === GET_RETRY_DELAYS_MS.length) throw err;
        await sleep2(GET_RETRY_DELAYS_MS[attempt]);
      }
    }
    throw lastErr ?? new Error("hub request failed");
  };
  const interpretResponse = async (res) => {
    const raw = await res.text();
    let body = null;
    if (raw !== "") {
      try {
        body = JSON.parse(raw);
      } catch (parseErr) {
        const err = new Error(`hub returned non-JSON response (${res.status})`, { cause: parseErr });
        err.status = res.status;
        throw err;
      }
    }
    if (!res.ok || !body || typeof body !== "object" || body.ok === false) {
      const err = new Error(body?.error ?? `hub request failed (${res.status})`);
      err.status = res.status;
      const code = body && typeof body === "object" ? body.code : void 0;
      if (code !== void 0) err.code = code;
      throw err;
    }
    return body;
  };
  async function call(path, init) {
    const { timeoutMs = 3e4, ...restInit } = init ?? {};
    const candidates = getCandidates();
    if (!activeBase || candidates.join("|") !== lastProbe.candidatesKey) {
      await hubAvailable2();
    }
    let base = activeBase ?? candidates[0];
    if (!base) throw new Error("DSH hub URL is not configured");
    const callerSignal = restInit.signal;
    const retryable = isIdempotentMethod(restInit.method);
    const request = (targetBase) => attemptAgainst(targetBase, {
      path,
      restInit,
      timeoutMs,
      retryable,
      callerSignal
    });
    const attempted = base;
    let res;
    try {
      res = await request(base);
    } catch (err) {
      if (activeBase === attempted) {
        stateEpoch += 1;
        activeBase = null;
        lastProbe = { at: 0, ok: false, base: null, candidatesKey: null };
      }
      const callerAborted = Boolean(callerSignal?.aborted);
      const safeToRetry = retryable || isConnRefused(err);
      if (!callerAborted && safeToRetry && await hubAvailable2({ force: true }) && activeBase) {
        base = activeBase;
        res = await request(base);
      } else {
        throw err;
      }
    }
    return interpretResponse(res);
  }
  function pinnedCall(pinnedBase) {
    return async (path, init) => {
      const { timeoutMs = 3e4, ...restInit } = init ?? {};
      const res = await attemptAgainst(pinnedBase, {
        path,
        restInit,
        timeoutMs,
        retryable: isIdempotentMethod(restInit.method),
        callerSignal: restInit.signal
      });
      return interpretResponse(res);
    };
  }
  const buildApi = (request) => ({
    probe: (binding) => request("/worker-probe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(binding) }).then((b) => b.result),
    spawn: (spec) => {
      const payload = {
        ...spec,
        ...spec?.permission !== void 0 ? { permission: spec.permission } : {},
        ...spec?.preset !== void 0 ? { preset: spec.preset } : {}
      };
      return request("/jobs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload)
      }).then((b) => b.job);
    },
    list: () => request("/jobs").then((b) => b.jobs),
    /**
     * Event-driven multi-job wait (`GET /jobs/wait`).
     *
     * ONE request covers every job the caller is tracking: the hub parks it on
     * the jobs' own `waiters` and answers the moment the requested condition
     * holds. That is the whole point of the route — the alternative (one poll
     * per job, every few seconds) is what used to cost a fork per watcher.
     *
     * `timeoutMs` is derived from the requested window plus a margin so a
     * slow-but-live hub is not mistaken for a dead one; client-side slicing is
     * the route's business now, not the caller's.
     *
     * @param {{ ids?: string[], mode?: string, wait?: number, coalesceMs?: number, signal?: any }} [options]
     */
    waitJobs: ({ ids, mode = "all", wait = 0, coalesceMs = 0, signal } = {}) => {
      const params = new URLSearchParams();
      const list = Array.isArray(ids) ? ids : [];
      params.set("ids", list.join(","));
      params.set("mode", mode);
      params.set("wait", String(wait));
      params.set("coalesce_ms", String(coalesceMs));
      return request(`/jobs/wait?${params.toString()}`, {
        timeoutMs: Math.max(3e4, wait * 1e3 + 15e3),
        ...signal === void 0 ? {} : { signal }
      });
    },
    /**
     * Enqueue a whole batch in ONE request (`POST /jobs/batch`).
     *
     * The hub validates every item before starting any, so a bad item refuses
     * the batch with nothing left running — which is what makes a fan-out of
     * 8–10 workers safe to hand over at once.
     */
    spawnBatch: (jobs2) => request("/jobs/batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobs: jobs2 }),
      timeoutMs: 6e4
    }).then((b) => b.jobs),
    // The LLM routes the HOST has configured. Only the hub can answer this: the
    // MCP server is a separate process with no ctx.llm. Returns [] rather than
    // throwing when the hub is too old to serve the route, so a stale hub
    // degrades to "cannot enumerate" instead of breaking the config tool.
    providers: () => request("/providers").then((b) => ({
      providers: b.providers ?? [],
      bindings: b.bindings ?? null,
      unavailable: false
    })).catch(() => ({ providers: [], bindings: null, unavailable: true })),
    // `waitSeconds = 0` keeps the plain "read it now" semantics; anything longer
    // is served by repeated short waits until the job settles or the budget ends.
    get: async (id, waitSeconds = 0) => {
      const rawWait = Number(waitSeconds);
      const effectiveWait = Number.isFinite(rawWait) && rawWait > 0 ? rawWait : 0;
      const deadline = Date.now() + effectiveWait * 1e3;
      const encodedId = encodeURIComponent(String(id));
      for (; ; ) {
        const remaining = Math.ceil((deadline - Date.now()) / 1e3);
        const slice = effectiveWait <= 0 ? 0 : Math.max(1, Math.min(MAX_POLL_SLICE_SECONDS2, remaining));
        const job = await request(`/jobs/${encodedId}?wait=${slice}`, { timeoutMs: (slice + 30) * 1e3 }).then((b) => b.job);
        if (!job || job.status !== "running" || effectiveWait <= 0 || Date.now() >= deadline) return job;
      }
    },
    // The hub's state-mutating POST guard (src/hub/index.mjs,
    // requireJsonContentType) refuses any POST that does not declare
    // `content-type: application/json` with a 415 UNSUPPORTED_MEDIA_TYPE. That
    // guard is the cross-origin-simple-request defence and is CORRECT, so this
    // call must declare the type and carry a body like every sibling here
    // (spawn / sessionTurn / closeSession / probe). Sending neither made every
    // MCP `dsh_worker_cancel` fail with 415 — a client-side regression, not a
    // guard bug.
    cancel: (id) => request(`/jobs/${encodeURIComponent(String(id))}/cancel`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({})
    }).then((b) => b.job),
    // ---------- persistent sessions (opt-in) ----------
    // The hub owns the session pool; these three calls are the whole MCP-side
    // surface. `sessionTurn` starts ONE more turn on an existing session and
    // returns immediately with the job view (the turn itself runs in the hub),
    // so the caller waits through the ordinary `get(id, waitSeconds)` path.
    // The session id is path-encoded: it is opaque hub data, not a slug.
    sessionTurn: (sessionId, spec) => request(`/sessions/${encodeURIComponent(sessionId)}/turns`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(spec ?? {})
    }).then((b) => b.job),
    listSessions: () => request("/sessions").then((b) => b.sessions ?? []),
    closeSession: (sessionId) => request(`/sessions/${encodeURIComponent(sessionId)}/close`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({})
    }).then(({ ok, ...rest }) => rest)
  });
  const hub2 = buildApi(call);
  function forBase2(pinnedUrl) {
    const base = normalizePinnedUrl(pinnedUrl);
    const api = buildApi(pinnedCall(base));
    return {
      ...api,
      /** The normalized base this client is pinned to. */
      url: base,
      /** Liveness of THIS base (a draining hub is not "available"). */
      ping: () => pingBase2(base),
      /** Full identity of THIS base (`managed` / `draining` / `kind` / `profile`). */
      probeInfo: () => probeBaseInfo2(base)
    };
  }
  hub2.forBase = forBase2;
  async function resolveHubTarget2(options = {}) {
    const {
      target = "auto",
      autoStart = true,
      profile = "web",
      bootTimeoutSec = 60,
      idleShutdownSec = 300,
      allowAutoStart = false,
      env: envOverride,
      config: config2,
      discovery,
      managedDiscovery,
      ensureManaged = ensureManagedWebHub
    } = options && typeof options === "object" ? options : {};
    const effectiveEnv = envOverride !== void 0 ? envOverride : env;
    const cfg = config2 !== void 0 ? config2 : safeRead(readConfig);
    const disc = discovery !== void 0 ? discovery : safeRead(readDiscovery);
    const managedDisc = managedDiscovery !== void 0 ? managedDiscovery : safeRead(readManagedDiscovery);
    const envRaw = pluginEnv("CREW_HUB", effectiveEnv ? { env: effectiveEnv } : void 0);
    const hasEnvOverride = typeof envRaw === "string" && stripTrailingSlash(envRaw) !== "";
    const explicitEnvUrl = hasEnvOverride ? normalizeClientHubUrl(envRaw) : null;
    const candidates = resolveHubCandidates({ env: effectiveEnv, config: cfg, discovery: disc });
    const diag = createDiagRound();
    if (hasEnvOverride && explicitEnvUrl === null) {
      diag.record({
        url: envRaw,
        status: null,
        reason: "invalid_hub_url",
        detail: "DSHPLUGIN_CREW_HUB must be a loopback http(s) URL with an explicit port and no credentials"
      });
      return null;
    }
    const managedRecordUrl = () => {
      if (!managedDisc) return null;
      if (isPidAlive(managedDisc.pid) === false) return null;
      return stripTrailingSlash(normalizeLoopbackHubUrl(managedDisc.url) ?? "") || null;
    };
    const launch = async () => {
      if (!(allowAutoStart && autoStart)) {
        if (diag.length === 0) {
          diag.record({
            url: null,
            status: null,
            reason: autoStart ? "no_managed_hub_record" : "auto_start_disabled",
            detail: autoStart ? "no live managed web hub record found and auto-start is not permitted for this call" : "hub_auto_start is disabled and no reachable hub was found"
          });
        }
        return null;
      }
      try {
        const launched = await ensureManaged({ profile, bootTimeoutSec, idleShutdownSec, env: effectiveEnv });
        const url = stripTrailingSlash(launched?.url);
        if (url === "") {
          diag.record({
            url: null,
            status: null,
            reason: "auto_start_failed",
            detail: "managed hub launch returned no URL"
          });
          return null;
        }
        diag.clear();
        return {
          url,
          kind: launched.kind ?? "web-managed",
          managed: true,
          reused: Boolean(launched.reused)
        };
      } catch (err) {
        diag.record({
          url: null,
          status: Number.isFinite(Number(err?.status)) ? Number(err.status) : null,
          reason: "auto_start_failed",
          detail: err?.message ?? String(err)
        });
        return null;
      }
    };
    if (target === "desktop") {
      for (const candidate of candidates) {
        const info = await probeBaseInfo2(candidate, diag);
        if (info?.ok && info.managed) {
          diag.record({
            url: candidate,
            status: 200,
            reason: "managed_hub_rejected",
            detail: "desktop target requires a non-managed hub"
          });
          continue;
        }
        if (info?.ok && !info.draining) {
          diag.clear();
          return { url: candidate, kind: info.kind ?? "desktop", managed: false };
        }
      }
      return null;
    }
    if (target === "web") {
      if (explicitEnvUrl) {
        const info = await probeBaseInfo2(explicitEnvUrl, diag);
        if (info?.ok && !info.draining) {
          diag.clear();
          return {
            url: explicitEnvUrl,
            kind: info.managed ? "web-managed" : "web-manual",
            managed: Boolean(info.managed)
          };
        }
        return null;
      }
      const discUrl2 = managedRecordUrl();
      if (discUrl2) {
        const info = await probeBaseInfo2(discUrl2, diag);
        if (info?.ok && !info.draining) {
          diag.clear();
          return { url: discUrl2, kind: "web-managed", managed: true };
        }
      }
      return launch();
    }
    const probedUrls = /* @__PURE__ */ new Set();
    for (const candidate of candidates) {
      probedUrls.add(candidate);
      const info = await probeBaseInfo2(candidate, diag);
      if (info?.ok && !info.draining) {
        diag.clear();
        return {
          url: candidate,
          kind: info.kind ?? (info.managed ? "web-managed" : "desktop"),
          managed: Boolean(info.managed)
        };
      }
    }
    if (explicitEnvUrl) return null;
    const discUrl = managedRecordUrl();
    if (discUrl && !probedUrls.has(discUrl)) {
      const info = await probeBaseInfo2(discUrl, diag);
      if (info?.ok && !info.draining) {
        diag.clear();
        return { url: discUrl, kind: "web-managed", managed: true };
      }
    }
    return launch();
  }
  const getActiveHubUrl2 = () => activeBase;
  const resetHubClientState2 = () => {
    stateEpoch += 1;
    probeSeq += 1;
    activeBase = null;
    lastProbe = { at: 0, ok: false, base: null, candidatesKey: null };
    inFlightProbe = null;
    clearProbeDiagnostics();
  };
  return {
    hubAvailable: hubAvailable2,
    hub: hub2,
    getActiveHubUrl: getActiveHubUrl2,
    resetHubClientState: resetHubClientState2,
    forBase: forBase2,
    probeBaseInfo: probeBaseInfo2,
    pingBase: pingBase2,
    resolveHubTarget: resolveHubTarget2,
    getLastProbeDiagnostics: getLastProbeDiagnostics2,
    /** Instance-bound draining retry: resets THIS client's cached base. */
    withDrainingRetry: (resolveTarget, fn) => withDrainingRetryUsing(resetHubClientState2, resolveTarget, fn)
  };
}
var defaultClient = createHubClient();
var {
  hubAvailable,
  hub,
  getActiveHubUrl,
  resetHubClientState,
  forBase,
  probeBaseInfo,
  pingBase,
  resolveHubTarget,
  getLastProbeDiagnostics
} = defaultClient;

// src/worker-profiles.mjs
var WORKER_PROFILES = {
  // --- Agy = Antigravity CLI (google3/jetski), measured with agy 1.1.16 ---
  //
  // Permission tradeoff: agy 1.1.16 has NO workspace-scoped permission mode.
  // The only non-interactive approval switches are the full-approval flag
  // --dangerously-skip-permissions ("Auto-approve all tool permission requests
  // without prompting") and --mode accept-edits (auto-apply edit suggestions).
  // --sandbox restricts the CLI terminal itself, which would cripple a coding
  // worker. A headless worker has nobody to answer prompts, so we use the
  // full-approval switch: the caller already trusts the worker with its cwd,
  // same as the DSH hub path (full agent tools).
  agy: {
    name: "agy",
    backend: "agy",
    // backend key implemented in cli-workers.mjs
    cli: "agy",
    // binary resolved from PATH at spawn time
    label: "Agy (Antigravity CLI) \u2014 CLI default model",
    // Measured 2026-08-21: `agy models` lists gemini-3.7/3.6/3.5-flash
    // (-high/-medium/-low), gemini-3.1-pro, claude-sonnet-4-6,
    // claude-opus-4-6-thinking, gpt-oss-120b-medium. The CLI resolves its
    // default model server-side and exposes it nowhere (logs, events and the
    // summaries db carry no model id), so we pass no --model and document the
    // default as "CLI default" instead of guessing.
    model: null,
    // null = CLI default effort. When the CALLER explicitly passes effort=
    // (off|high|max), it maps to agy's native low|medium|high.
    effort: null,
    effortMap: { off: "low", high: "medium", max: "high" },
    permission: "--dangerously-skip-permissions + --mode accept-edits (FULL approval: auto-approves all tool permission requests; agy 1.1.16 offers no workspace-scoped permission mode)",
    bypassesPermissions: true,
    notes: "output: stream-json NDJSON (init / step_update / result). Activity signal: step_update events (text_delta + usage) while generating."
  },
  // --- Grok = grok-build CLI, measured with grok 1.0.3 ---
  //
  // Permission tradeoff: grok DOES have finer-grained modes, but the docs
  // (docs.x.ai, "Permissions and safety" / "Agent mode") explicitly say that
  // in non-interactive sessions restricted modes block tool calls ("Auto mode
  // blocked this action …") and recommend always-approve for automation:
  // "For automation that must run tools without interactive approval, use
  // always-approve (and deny rules if you need hard blocks)". Empirically on
  // 2026-08-21 acceptEdits ran a terminal command that wrote outside the cwd
  // ($HOME) without asking, so it is NOT a command-scoped restriction anyway.
  // We therefore use bypassPermissions (always-approve); deny rules, hooks and
  // some shell ask rules still apply, so users can hard-block via ~/.grok.
  grok: {
    name: "grok",
    backend: "grok",
    cli: "grok",
    label: "Grok (grok-4.5)",
    // Measured 2026-08-21: `grok models` → "* grok-4.5 (default)".
    model: "grok-4.5",
    // grok-4.5 is not a reasoning model; --reasoning-effort is not passed.
    effort: null,
    effortMap: null,
    permission: "--permission-mode bypassPermissions (always-approve; docs.x.ai recommends always-approve for headless automation; deny rules/hooks still apply)",
    bypassesPermissions: true,
    notes: "output: streaming-messages-json NDJSON (system init / stream_event Anthropic wire events / whole assistant message / result). Activity signal: content_block_delta + thinking_delta stream events."
  }
};
function resolveProfile(name) {
  if (typeof name !== "string" || !Object.hasOwn(WORKER_PROFILES, name)) {
    throw new Error(
      `unknown worker profile "${name}" (available: ${Object.keys(WORKER_PROFILES).join(", ")})`
    );
  }
  return WORKER_PROFILES[name];
}
function listProfiles() {
  return Object.values(WORKER_PROFILES).map((p) => ({
    name: p.name,
    backend: p.backend,
    label: p.label,
    model: p.model,
    effort: p.effort,
    permission: p.permission,
    cli: p.cli
  }));
}

// src/cwd-lock.mjs
import { dirname as dirname5, resolve as resolve2 } from "node:path";
import { existsSync as existsSync4, realpathSync } from "node:fs";
var locks = /* @__PURE__ */ new Map();
function windowsRootOf(p) {
  const m = /^(?:[A-Za-z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+[\\/]?)/.exec(p);
  return m ? m[0] : "/";
}
function normalizeCwd(cwd) {
  const raw = String(cwd);
  try {
    return realpathSync.native(raw);
  } catch {
    const abs = resolve2(raw);
    if (process.platform !== "win32") return abs;
    const tail = [];
    let cur = abs;
    const root = windowsRootOf(cur);
    while (cur && cur !== root && !existsSync4(cur)) {
      const parent = dirname5(cur);
      if (parent === cur) break;
      tail.unshift(cur.slice(parent.length).replace(/^[\\/]+/, ""));
      cur = parent;
    }
    let base = cur;
    if (cur && existsSync4(cur)) {
      try {
        base = realpathSync.native(cur);
      } catch {
        base = cur;
      }
    } else if (root && abs.startsWith(root)) {
      base = root.toUpperCase();
    }
    if (tail.length === 0) return base;
    return resolve2(base, ...tail.map((seg) => seg.toLowerCase()));
  }
}
var CwdLockError = class extends Error {
  constructor(holder) {
    super(
      `workspace "${holder.cwd}" is already held by a running worker (job ${holder.jobId}, backend ${holder.backend}, mode ${holder.mode}, started at ${holder.startedAt}). Refusing this dispatch instead of queueing it: two workers writing the same repo concurrently corrupt files. Wait for that job to settle, cancel it, or pass allow_concurrent_cwd: true if this task is read-only.`
    );
    this.name = "CwdLockError";
    this.holder = { ...holder };
  }
};
function lockKeyOf(canonical) {
  return process.platform === "win32" ? canonical.toLowerCase() : canonical;
}
function acquireCwdLock({ cwd, jobId, backend, mode, startedAt, allowConcurrent = false }) {
  if (allowConcurrent) return { holder: null, release() {
  } };
  const canonical = normalizeCwd(cwd);
  const key = lockKeyOf(canonical);
  const existing = locks.get(key);
  if (existing) throw new CwdLockError(existing);
  const holder = { jobId, backend, mode, startedAt, cwd: canonical };
  locks.set(key, holder);
  let released = false;
  return {
    holder,
    release() {
      if (released) return;
      released = true;
      if (locks.get(key) === holder) locks.delete(key);
    }
  };
}
async function BooleanPromise(fnResult) {
  try {
    return Boolean(await fnResult);
  } catch {
    return false;
  }
}
async function acquireCwdLockWithSelfHeal({
  cwd,
  jobId,
  backend,
  mode,
  startedAt,
  allowConcurrent = false,
  isHolderStale: isHolderStale2
}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return acquireCwdLock({ cwd, jobId, backend, mode, startedAt, allowConcurrent });
    } catch (err) {
      if (!(err instanceof CwdLockError) || attempt > 0 || typeof isHolderStale2 !== "function") {
        throw err;
      }
      const stale = await BooleanPromise(isHolderStale2(err.holder));
      if (!stale) throw err;
      const key = lockKeyOf(normalizeCwd(cwd));
      const current = locks.get(key);
      if (current && current.jobId === err.holder.jobId && current.startedAt === err.holder.startedAt) {
        locks.delete(key);
      }
    }
  }
}
function updateCwdLockHolder({ cwd, jobId, expectedHolder }) {
  const holder = locks.get(lockKeyOf(normalizeCwd(cwd)));
  if (!holder) return false;
  if (expectedHolder !== void 0) {
    if (holder !== expectedHolder) return false;
  } else if (holder.jobId !== null) {
    return false;
  }
  holder.jobId = jobId;
  return true;
}
function releaseCwdLockByJobId(jobId) {
  for (const [key, holder] of locks) {
    if (holder.jobId === jobId) {
      locks.delete(key);
      return true;
    }
  }
  return false;
}
function getCwdLocks() {
  return [...locks.values()].map((holder) => ({ cwd: holder.cwd, holder: { ...holder } }));
}

// src/origin-guard.mjs
var ORIGIN_CHAIN_ENV = "DSH_CREW_ORIGIN_CHAIN";
var ORIGIN_DEPTH_ENV = "DSH_CREW_DEPTH";
var DEFAULT_ORIGIN_DEPTH_LIMIT = 3;
function readInheritedOrigin(env = process.env) {
  const empty = { chain: [], depth: 0 };
  try {
    const raw = env[ORIGIN_CHAIN_ENV];
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return empty;
    const chain = [];
    for (const h of parsed) {
      if (!h || typeof h !== "object") continue;
      if (typeof h.backend !== "string" || !h.backend) continue;
      if (typeof h.cwd !== "string" || !h.cwd) continue;
      chain.push({
        backend: h.backend,
        cwd: normalizeCwd(h.cwd),
        source: typeof h.source === "string" ? h.source : null
      });
    }
    return { chain, depth: chain.length };
  } catch {
    return empty;
  }
}
function formatChain(chain) {
  return chain.map((h, i) => `  ${i + 1}. ${h.source ?? "unknown-host"} \u2192 ${h.backend} @ ${h.cwd}`).join("\n");
}
function extendOrigin({ inherited, backend, cwd, source = null, depthLimit = DEFAULT_ORIGIN_DEPTH_LIMIT }) {
  const hop = { backend, cwd: normalizeCwd(cwd), source };
  const chain = [...inherited.chain, hop];
  const depth = chain.length;
  const seen = /* @__PURE__ */ new Map();
  for (const h of chain) {
    const key = h.backend + "\0" + h.cwd;
    const first = seen.get(key);
    if (first) {
      return {
        ok: false,
        error: {
          code: "origin-loop",
          reason: "origin loop detected (duplicate backend+cwd)",
          message: `Worker self-dispatch loop detected \u2014 refusing to dispatch.
The hop ${backend} @ ${hop.cwd} repeats an earlier hop of the origin chain; dispatching it would close a worker\u2192worker cycle, the classic recursive self-amplification (quota burns in minutes, invisible from any single vantage point).
Origin chain (source \u2192 backend @ cwd):
${formatChain(chain)}`,
          chain,
          depth,
          limit: depthLimit,
          duplicate: hop
        }
      };
    }
    seen.set(key, h);
  }
  if (depth > depthLimit) {
    return {
      ok: false,
      error: {
        code: "origin-depth-exceeded",
        reason: "origin chain depth limit exceeded",
        message: `Origin chain depth ${depth} exceeds the configured limit of ${depthLimit} \u2014 refusing to dispatch.
This dispatch would nest workers ${depth} levels deep; beyond the limit, nesting is almost certainly workers spawning workers (recursive self-amplification).
Origin chain (source \u2192 backend @ cwd):
${formatChain(chain)}
Raise the limit via dsh_worker_config origin_depth_limit only if this nesting is deliberate.`,
        chain,
        depth,
        limit: depthLimit
      }
    };
  }
  return { ok: true, origin: { chain, depth, limit: depthLimit } };
}

// src/permission-policy.mjs
import { execFile } from "node:child_process";
import { promisify } from "node:util";
var execFileAsync = promisify(execFile);
var PERMISSIONS = Object.freeze(["read-only", "workspace-write", "auto", "full-access"]);
var PERMISSION_LEVEL = Object.freeze({
  "read-only": 0,
  "workspace-write": 1,
  auto: 1,
  "full-access": 2
});
var SANDBOX_MODE_BY_PERMISSION = Object.freeze({
  "read-only": "read-only",
  "workspace-write": "workspace-write",
  auto: "workspace-write",
  "full-access": "danger-full-access"
});
var MAX_PERMISSION_ENV = "DSH_CREW_MAX_PERMISSION";
var FULL_ACCESS_WARNING = "WARNING: Running with danger-full-access (unrestricted host filesystem/command access).";
var PermissionError = class extends Error {
  constructor(message, code) {
    super(message);
    this.name = "PermissionError";
    this.code = code;
  }
};
function assertValidPermission(value, label = "permission") {
  if (typeof value !== "string" || !Object.hasOwn(PERMISSION_LEVEL, value)) {
    throw new PermissionError(
      `unknown ${label} ${JSON.stringify(value)} (expected: ${PERMISSIONS.join(", ")})`,
      label === MAX_PERMISSION_ENV || label === "maxPermission" ? "invalid-max-permission" : "unknown-permission"
    );
  }
  return value;
}
function stricterPermission(a, b) {
  if (a === void 0) return b === void 0 ? void 0 : assertValidPermission(b, "maxPermission");
  assertValidPermission(a, "maxPermission");
  if (b === void 0) return a;
  assertValidPermission(b, "maxPermission");
  const diff = PERMISSION_LEVEL[a] - PERMISSION_LEVEL[b];
  if (diff < 0) return a;
  if (diff > 0) return b;
  if (a === "workspace-write" || b === "workspace-write") return "workspace-write";
  return a;
}
function readMaxPermission({ maxPermission, env = process.env } = {}) {
  const envRaw = env?.[MAX_PERMISSION_ENV];
  const hasEnv = envRaw !== void 0 && envRaw !== null && String(envRaw).trim() !== "";
  const envCeiling = hasEnv ? assertValidPermission(String(envRaw).trim(), MAX_PERMISSION_ENV) : void 0;
  const optCeiling = maxPermission !== void 0 ? assertValidPermission(maxPermission, "maxPermission") : void 0;
  return stricterPermission(envCeiling, optCeiling);
}
function resolveWorkerPermission({
  permission,
  allowConcurrentCwd = false,
  maxPermission,
  env = process.env
} = {}) {
  if (permission !== void 0) {
    assertValidPermission(permission, "permission");
    if (allowConcurrentCwd && permission !== "read-only") {
      throw new PermissionError(
        `allow_concurrent_cwd requires permission="read-only" (got ${JSON.stringify(permission)})`,
        "concurrent-cwd-conflict"
      );
    }
  }
  const effectivePermission = (
    /** @type {import('./types.d.ts').WorkerPermission} */
    permission ?? (allowConcurrentCwd ? "read-only" : "workspace-write")
  );
  const ceiling = readMaxPermission({ maxPermission, env });
  if (ceiling !== void 0 && PERMISSION_LEVEL[effectivePermission] > PERMISSION_LEVEL[ceiling]) {
    throw new PermissionError(
      `permission "${effectivePermission}" exceeds maxPermission "${ceiling}"`,
      "permission-ceiling-exceeded"
    );
  }
  const effectiveSandboxMode = SANDBOX_MODE_BY_PERMISSION[effectivePermission];
  const childMaxPermission = stricterPermission(ceiling, effectivePermission);
  return {
    permission: effectivePermission,
    effective_sandbox_mode: effectiveSandboxMode,
    maxPermission: ceiling,
    childMaxPermission,
    ...effectivePermission === "full-access" ? { permission_warning: FULL_ACCESS_WARNING } : {}
  };
}
function resolveEffectivePreset({ preset, tier = "flash", permission, config: config2 = {} } = {}) {
  if (typeof preset === "string" && preset.trim() !== "") return preset.trim();
  if (permission === "read-only" && typeof config2?.preset_readonly === "string" && config2.preset_readonly.trim() !== "") {
    return config2.preset_readonly.trim();
  }
  const configured2 = tier === "flash" ? config2?.preset_flash : tier === "pro" ? config2?.preset_pro : void 0;
  if (typeof configured2 === "string" && configured2.trim() !== "") return configured2.trim();
  const customPreset = findCustomTier(tier, config2)?.preset;
  if (typeof customPreset === "string" && customPreset.trim() !== "") return customPreset.trim();
  return "default";
}
var ACL_MARKER_NAMES = "AclWriteGrant|materializeAclGrant";
var ACL_MARKER_PATTERNS = [
  new RegExp(`\\b(?:${ACL_MARKER_NAMES})\\b[\\s\\S]{0,80}?\\b(?:Win32|failed|failure|error|denied|EACCES|EPERM)\\b`, "i"),
  new RegExp(`\\b(?:failed|failure|error|denied|EACCES|EPERM)\\b[\\s\\S]{0,80}?\\b(?:${ACL_MARKER_NAMES})\\b`, "i"),
  new RegExp(`\\bat\\s+(?:async\\s+)?(?:new\\s+)?[\\w.$]*\\b(?:${ACL_MARKER_NAMES})\\b`, "i")
];

// src/process-info.mjs
import { execFileSync } from "node:child_process";
function validPid(pid) {
  return typeof pid === "number" && Number.isInteger(pid) && pid > 0 && pid <= 2147483647;
}
function query(pid, field, { platform = process.platform, run = execFileSync } = {}) {
  if (!validPid(pid)) return { ok: false, reason: "bad-pid" };
  const options = { encoding: "utf8", timeout: platform === "win32" ? 1e4 : 3e3, maxBuffer: 256 * 1024, windowsHide: true };
  try {
    if (platform !== "win32") {
      const value2 = String(run("ps", ["-p", String(pid), "-o", field === "name" ? "comm=" : "command="], options) ?? "").trim();
      return value2 === "" ? { ok: false, reason: "no-such-process" } : { ok: true, [field]: value2 };
    }
    const script = `$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding; $entry = Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}' -Property ProcessId,Name,CommandLine; if ($null -eq $entry) { 'null' } else { $entry | Select-Object ProcessId, Name, CommandLine | ConvertTo-Json -Compress }`;
    const output = String(run("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", script], options) ?? "").replace(/^\ufeff/, "").trim();
    let record2;
    try {
      record2 = JSON.parse(output);
    } catch {
      return { ok: false, reason: "process-query-failed", detail: "CIM returned invalid JSON" };
    }
    if (record2 === null) return { ok: false, reason: "no-such-process" };
    const value = record2?.[field === "name" ? "Name" : "CommandLine"];
    if (record2?.ProcessId !== pid || typeof value !== "string" || value.trim() === "") {
      return { ok: false, reason: "process-query-failed", detail: "CIM did not return the requested process field" };
    }
    return { ok: true, [field]: value.trim() };
  } catch (error2) {
    if (platform !== "win32" && error2?.status === 1) return { ok: false, reason: "no-such-process" };
    return { ok: false, reason: platform === "win32" ? "process-query-failed" : "ps-failed", detail: error2?.message ?? String(error2) };
  }
}
function readProcessName(pid, options) {
  return query(pid, "name", options);
}
function executableName(value) {
  return String(value).split(/[\\/]/).pop().toLowerCase();
}
function detectOrchestrator({ env = process.env, parentPid = process.ppid, readName = readProcessName } = {}) {
  if (env.CLAUDECODE || env.CLAUDE_CODE_ENTRYPOINT) return "claude-code";
  try {
    const info = readName(parentPid);
    if (!info.ok) return "unknown";
    const name = executableName(info.name);
    if (name.includes("claude")) return "claude-code";
    if (name.includes("codex")) return "codex";
    return name || "unknown";
  } catch {
    return "unknown";
  }
}

// src/proc-kill.mjs
function procAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    if (err?.code === "ESRCH") return false;
    return err?.code === "EPERM";
  }
}

// src/mcp/hub-router.mjs
var MAX_ROUTE_ENTRIES = 2e3;
function resolveHubOptions(config2, allowAutoStart) {
  return {
    target: config2.hub_target,
    autoStart: config2.hub_auto_start,
    profile: config2.hub_profile,
    bootTimeoutSec: config2.hub_boot_timeout_sec,
    idleShutdownSec: config2.hub_idle_shutdown_sec,
    allowAutoStart
  };
}
function isHubBusinessError(err) {
  return Number.isFinite(Number(err?.status));
}
function isHubJobNotFound(err) {
  if (Number(err?.status) === 404) return true;
  return /no such job/i.test(String(err?.message ?? err));
}
function hubBusinessRefusal(err) {
  return { error: err?.message ?? String(err), ...err?.code ? { code: err.code } : {} };
}
function hubUnreachable(err, hubUrl) {
  return {
    error: "hub not reachable",
    retryable: true,
    cause: err?.message ?? String(err),
    hub_url: redactHubUrl(hubUrl ?? getActiveHubUrl())
  };
}
function isConnRefusedError(err) {
  if (!err) return false;
  if (err.code === "ECONNREFUSED" || err.cause?.code === "ECONNREFUSED") return true;
  const agg = err.cause?.errors;
  return Array.isArray(agg) && agg.length > 0 && agg.every((e) => e?.code === "ECONNREFUSED");
}
function activeLockedJobIds() {
  const locked = /* @__PURE__ */ new Set();
  for (const entry of getCwdLocks()) {
    if (typeof entry?.holder?.jobId === "string" && entry.holder.jobId !== "") {
      locked.add(entry.holder.jobId);
    }
  }
  return locked;
}
function lruTouch(map, key) {
  if (!map.has(key)) return void 0;
  const val = map.get(key);
  map.delete(key);
  map.set(key, val);
  return val;
}
function lruSet(map, key, value, maxSize = MAX_ROUTE_ENTRIES, protectActiveLocks = false) {
  if (map.has(key)) {
    map.delete(key);
    map.set(key, value);
    return;
  }
  if (map.size >= maxSize) {
    let victim;
    if (protectActiveLocks) {
      const locked = activeLockedJobIds();
      for (const candidate of map.keys()) {
        if (!locked.has(candidate)) {
          victim = candidate;
          break;
        }
      }
    }
    if (victim === void 0) victim = map.keys().next().value;
    if (victim !== void 0) map.delete(victim);
  }
  map.set(key, value);
}
function createHubRouter({ getConfig }) {
  const hubJobRoutes = /* @__PURE__ */ new Map();
  const hubSessionRoutes = /* @__PURE__ */ new Map();
  const hubOrigins = /* @__PURE__ */ new Map();
  const hubDispatchMeta = /* @__PURE__ */ new Map();
  function recordJobRoute(jobId, hubInfo) {
    if (typeof jobId !== "string" || jobId === "") return;
    if (!hubInfo || typeof hubInfo.url !== "string" || hubInfo.url === "") return;
    lruSet(hubJobRoutes, jobId, { url: hubInfo.url, kind: hubInfo.kind ?? null }, MAX_ROUTE_ENTRIES, true);
  }
  function recordSessionRoute(sessionId, hubInfo) {
    if (typeof sessionId !== "string" || sessionId === "") return;
    if (!hubInfo || typeof hubInfo.url !== "string" || hubInfo.url === "") return;
    lruSet(hubSessionRoutes, sessionId, { url: hubInfo.url, kind: hubInfo.kind ?? null }, MAX_ROUTE_ENTRIES, false);
  }
  function getJobRouteUrl(jobId) {
    return lruTouch(hubJobRoutes, jobId)?.url ?? null;
  }
  function hasSessionRoute(sessionId) {
    return hubSessionRoutes.has(sessionId);
  }
  function getSessionRoute(sessionId) {
    return lruTouch(hubSessionRoutes, sessionId) ?? null;
  }
  function deleteSessionRoute(sessionId) {
    hubSessionRoutes.delete(sessionId);
  }
  function attachOrigin(view, jobId) {
    if (!view || typeof view !== "object") return view;
    const o = lruTouch(hubOrigins, jobId);
    if (o && view.origin_depth === void 0) {
      view.origin_depth = o.depth;
      view.origin_chain = o.chain;
    }
    const m = lruTouch(hubDispatchMeta, jobId);
    if (m) {
      if (view.permission === void 0) view.permission = m.permission;
      if (view.effective_sandbox_mode === void 0) view.effective_sandbox_mode = m.effective_sandbox_mode;
      if (view.preset === void 0) view.preset = m.preset;
      if (m.permission_warning && view.permission_warning === void 0) view.permission_warning = m.permission_warning;
    }
    return view;
  }
  function registerHubJob(item, view, hubInfo) {
    if (!view || typeof view !== "object" || typeof view.id !== "string" || view.id === "") return view;
    if (!item?.allowConcurrent && item?.lock?.holder) {
      updateCwdLockHolder({ cwd: item.workDir, jobId: view.id, expectedHolder: item.lock.holder });
    }
    recordJobRoute(view.id, hubInfo);
    lruSet(hubOrigins, view.id, item.origin, MAX_ROUTE_ENTRIES, true);
    lruSet(hubDispatchMeta, view.id, {
      permission: item.perm.permission,
      effective_sandbox_mode: item.perm.effective_sandbox_mode,
      preset: item.effectivePreset,
      ...item.perm.permission_warning ? { permission_warning: item.perm.permission_warning } : {}
    }, MAX_ROUTE_ENTRIES, true);
    return attachOrigin(view, view.id);
  }
  function resolveOptions(allowAutoStart) {
    return resolveHubOptions(getConfig(), allowAutoStart);
  }
  async function resolveTarget(allowAutoStart) {
    return resolveHubTarget(resolveOptions(allowAutoStart));
  }
  async function pinnedJobClient(jobId) {
    const pinnedUrl = getJobRouteUrl(jobId);
    if (pinnedUrl) return { client: hub.forBase(pinnedUrl), url: pinnedUrl, resolved: null };
    const resolved = await resolveTarget(false);
    if (resolved) return { client: hub.forBase(resolved.url), url: resolved.url, resolved };
    return { client: hub, url: null, resolved: null };
  }
  async function resolveDispatchHub(persistentSessionId, sessionPinned) {
    if (sessionPinned) return getSessionRoute(persistentSessionId);
    const resolved = await resolveTarget(true);
    return resolved;
  }
  async function runWithDrainingRetry({ initialHub = null, onRebind, allowAutoStart = true } = {}, fn) {
    let reused = false;
    let currentHub = initialHub;
    const resolveNext = async () => {
      if (currentHub && !reused) {
        reused = true;
        return { client: hub.forBase(currentHub.url), hub: currentHub };
      }
      const fresh = await resolveTarget(allowAutoStart);
      if (!fresh) return null;
      currentHub = fresh;
      onRebind?.(fresh);
      return { client: hub.forBase(fresh.url), hub: fresh };
    };
    const first = await resolveNext();
    if (!first) throw new Error("no DSH hub is reachable");
    try {
      return await fn(first.client, first.hub);
    } catch (err) {
      if (!isHubShuttingDownError(err) && !isConnRefusedError(err)) throw err;
      try {
        resetHubClientState();
      } catch {
      }
      const next = await resolveNext();
      if (!next) throw err;
      return fn(next.client, next.hub);
    }
  }
  function releaseLocksForNoJobId(itemOrItems) {
    if (Array.isArray(itemOrItems)) {
      for (const item of itemOrItems) item?.lock?.release();
      return;
    }
    itemOrItems?.lock?.release();
  }
  async function holderIsStale(holder) {
    if (!holder || typeof holder !== "object") return false;
    if (holder.mode === "hub") {
      if (!holder.jobId) return false;
      try {
        const pinnedUrl = getJobRouteUrl(holder.jobId);
        let client = hub;
        if (pinnedUrl) {
          client = hub.forBase(pinnedUrl);
        } else {
          const resolved = await resolveTarget(false);
          if (resolved) client = hub.forBase(resolved.url);
        }
        if ((await client.get(holder.jobId, 0)).status !== "running") return true;
        return false;
      } catch (err) {
        if (isHubJobNotFound(err)) return true;
        return false;
      }
    }
    if (holder.mode === "cli") {
      if (!holder.jobId) return false;
      const job = getJob(holder.jobId);
      if (!job || job.status !== "running") return true;
      if (job.pid && !procAlive(job.pid)) return true;
      return false;
    }
    return false;
  }
  async function reconcileAllHubWait({ ids, latest, activeHub, releaseSettled }) {
    const probeClient = activeHub ? hub.forBase(activeHub.url) : hub;
    const probed = await Promise.all(ids.map(async (id) => {
      try {
        return await probeClient.get(id, 0);
      } catch (probeErr) {
        if (isHubJobNotFound(probeErr)) {
          latest.delete(id);
          return null;
        }
        return latest.get(id) ?? { id, status: "running" };
      }
    }));
    for (const view of probed) if (view?.id) latest.set(view.id, attachOrigin(view, view.id));
    releaseSettled();
  }
  async function releaseIfSettled(item, jobId, err) {
    if (item.backend === "hub") {
      if (isHubJobNotFound(err)) {
        item.lock?.release();
        return;
      }
      try {
        const pinnedUrl = getJobRouteUrl(jobId);
        let probeClient = hub;
        if (pinnedUrl) {
          probeClient = hub.forBase(pinnedUrl);
        } else {
          const resolved = await resolveTarget(false);
          if (resolved) probeClient = hub.forBase(resolved.url);
        }
        const probed = await probeClient.get(jobId, 0);
        if (!probed || probed.status !== "running") item.lock?.release();
      } catch (probeErr) {
        if (isHubJobNotFound(probeErr)) item.lock?.release();
      }
      return;
    }
    const job = getJob(jobId);
    if (!job || job.status !== "running" || job.pid && !procAlive(job.pid)) {
      releaseCwdLockByJobId(jobId);
    }
  }
  async function getHubJobResult(jobId) {
    let view;
    const { client: jobClient, url: jobUrl } = await pinnedJobClient(jobId);
    try {
      view = await jobClient.get(jobId, 0);
    } catch (err) {
      if (isHubJobNotFound(err)) releaseCwdLockByJobId(jobId);
      return { errorPayload: isHubBusinessError(err) ? hubBusinessRefusal(err) : hubUnreachable(err, jobUrl) };
    }
    if (!view || typeof view !== "object" || typeof view.id !== "string" || view.id === "") {
      return {
        errorPayload: {
          error: "hub returned malformed job response",
          code: "MALFORMED_HUB_RESPONSE",
          hub_url: redactHubUrl(jobUrl ?? getActiveHubUrl())
        }
      };
    }
    attachOrigin(view, view.id);
    if (view.status !== "running") releaseCwdLockByJobId(jobId);
    return { view };
  }
  async function cancelHubJob(jobId) {
    let view;
    const { client: jobClient, url: jobUrl } = await pinnedJobClient(jobId);
    try {
      view = await jobClient.cancel(jobId);
    } catch (err) {
      if (isHubJobNotFound(err)) releaseCwdLockByJobId(jobId);
      return { errorPayload: isHubBusinessError(err) ? hubBusinessRefusal(err) : hubUnreachable(err, jobUrl) };
    }
    if (!view || typeof view !== "object" || typeof view.id !== "string" || view.id === "") {
      return {
        errorPayload: {
          error: "hub returned malformed job response",
          code: "MALFORMED_HUB_RESPONSE",
          hub_url: redactHubUrl(jobUrl ?? getActiveHubUrl())
        }
      };
    }
    attachOrigin(view, view.id);
    releaseCwdLockByJobId(jobId);
    return { view };
  }
  async function listAndReconcileStatus() {
    const resolved = await resolveTarget(false);
    const urlsToQuery = [];
    if (resolved?.url) urlsToQuery.push(resolved.url);
    for (const entry of hubJobRoutes.values()) {
      if (entry?.url && !urlsToQuery.includes(entry.url)) urlsToQuery.push(entry.url);
    }
    const respondedByUrl = /* @__PURE__ */ new Map();
    const remoteJobsById = /* @__PURE__ */ new Map();
    const isShardRow = (job) => typeof job?.origin === "string" && job.origin !== "" && job.originShardUpdatedAt !== void 0;
    for (const url of urlsToQuery) {
      const list = await hub.forBase(url).list().catch(() => null);
      respondedByUrl.set(url, list);
      for (const job of Array.isArray(list) ? list : []) {
        if (!job || typeof job.id !== "string") continue;
        const existing = remoteJobsById.get(job.id);
        if (existing) {
          const existingIsShard = isShardRow(existing);
          const nextIsShard = isShardRow(job);
          if (!existingIsShard && nextIsShard) continue;
          if (existingIsShard && nextIsShard) {
            const existingAlive = existing.originWriterAlive !== false;
            const nextAlive = job.originWriterAlive !== false;
            if (existingAlive && !nextAlive) continue;
          }
        }
        remoteJobsById.set(job.id, job);
      }
    }
    const remoteJobs = [...remoteJobsById.values()];
    for (const l of getCwdLocks()) {
      if (l.holder.mode !== "hub") continue;
      const j = remoteJobsById.get(l.holder.jobId);
      if (j && j.originWriterAlive === false) {
        releaseCwdLockByJobId(l.holder.jobId);
        continue;
      }
      const ownerUrl = getJobRouteUrl(l.holder.jobId) ?? resolved?.url ?? null;
      if (ownerUrl === null) continue;
      const answered = respondedByUrl.get(ownerUrl);
      if (answered === null || answered === void 0) continue;
      if (j === void 0 || j.status !== "running") releaseCwdLockByJobId(l.holder.jobId);
    }
    for (const j of remoteJobs) attachOrigin(j, j.id);
    for (const l of getCwdLocks()) {
      if (l.holder.mode !== "cli") continue;
      const j = getJob(l.holder.jobId);
      if (!j || j.status !== "running" || j.pid && !procAlive(j.pid)) releaseCwdLockByJobId(l.holder.jobId);
    }
    return remoteJobs;
  }
  async function closePinnedSession(sessionId, standaloneMessage) {
    const pinnedUrl = getSessionRoute(sessionId)?.url ?? null;
    let targetUrl = pinnedUrl;
    if (!targetUrl) {
      const resolved = await resolveTarget(false);
      if (!resolved) {
        return { refusal: { error: standaloneMessage, code: "PERSISTENT_STANDALONE_UNSUPPORTED" } };
      }
      targetUrl = resolved.url;
    }
    try {
      const result = await hub.forBase(targetUrl).closeSession(sessionId);
      deleteSessionRoute(sessionId);
      return { payload: { ...result, session_id: result?.session_id ?? sessionId } };
    } catch (err) {
      if (isHubJobNotFound(err) || err?.code === "SESSION_CLOSED") deleteSessionRoute(sessionId);
      return {
        payload: {
          error: err?.message ?? String(err),
          ...err?.code ? { code: err.code } : {},
          session_id: sessionId,
          closed: false
        }
      };
    }
  }
  return {
    recordJobRoute,
    recordSessionRoute,
    getJobRouteUrl,
    hasSessionRoute,
    getSessionRoute,
    deleteSessionRoute,
    attachOrigin,
    registerHubJob,
    resolveOptions,
    resolveTarget,
    pinnedJobClient,
    resolveDispatchHub,
    runWithDrainingRetry,
    releaseLocksForNoJobId,
    holderIsStale,
    reconcileAllHubWait,
    releaseIfSettled,
    getHubJobResult,
    cancelHubJob,
    listAndReconcileStatus,
    closePinnedSession
  };
}

// src/mcp/swarm-dispatch.mjs
import { existsSync as existsSync6 } from "node:fs";
import { fileURLToPath } from "node:url";

// src/result-offload.mjs
import { createHash } from "node:crypto";
import { existsSync as existsSync5, mkdirSync as mkdirSync5, readFileSync as readFileSync6, renameSync as renameSync3, unlinkSync as unlinkSync2, writeFileSync as writeFileSync4 } from "node:fs";
import * as nodeFs from "node:fs";
import { homedir as homedir5 } from "node:os";
import { basename as basename3, dirname as dirname6, join as join7, resolve as resolve3 } from "node:path";

// src/summary-parser.mjs
var SUMMARY_TYPES = Object.freeze({
  READ_ONLY: "read-only",
  IMPLEMENTATION: "implementation"
});
var READ_ONLY_CONTRACT = [
  "Report format requirement (begin your final response with this exact summary block):",
  "VERDICT: <PASS | FAIL | NEEDS_INFO>",
  "FINDINGS:",
  "- [severity] file:line | <trigger condition> | <minimal fix>",
  "(Write `- none` under FINDINGS if there are no findings.)"
].join("\n");
var IMPLEMENTATION_CONTRACT = [
  "Report format requirement (begin your final response with this exact summary block):",
  "CHANGED:",
  "- <changed file path, or `- none`>",
  "VERIFIED:",
  "- <verification run and observed result, or `- none`>",
  "UNVERIFIED:",
  "- <unverified items or risks honestly listed, or `- none`>"
].join("\n");
var READ_ONLY_KEYS = /* @__PURE__ */ new Set(["VERDICT", "FINDINGS"]);
var IMPLEMENTATION_KEYS = /* @__PURE__ */ new Set(["CHANGED", "VERIFIED", "UNVERIFIED"]);
var HEADER_RE = /^(?:#{1,6}\s+)?(?:\*\*(VERDICT|FINDINGS|CHANGED|VERIFIED|UNVERIFIED)(?::\*\*\s*(.*)|\*\*\s*:\s*(.*)|\*\*\s*$)|(VERDICT|FINDINGS|CHANGED|VERIFIED|UNVERIFIED)(?:\s*:\s*(.*)|\s*$))/;
function matchHeader(line) {
  const m = line.match(HEADER_RE);
  if (!m) return null;
  const key = m[1] ?? m[4];
  const inline = (m[2] ?? m[3] ?? m[5] ?? "").trim();
  return { key, inline };
}
var LIST_ITEM_RE = /^\s*(?:[-*+]|\d+\.)\s+(.+?)\s*$/;
var NONE_RE = /^(?:[-*+]\s*)?\(?none\)?\.?$/i;
var FENCE_OPEN_RE = /^(`{3,}|~{3,})[^\n]*$/;
var CONTRACT_HEADER_LINE_RE = {
  VERDICT: /^[ \t]*(?:#{1,6}\s+)?(?:\*\*VERDICT(?::\*\*|\*\*\s*:)|VERDICT\s*:)/m,
  FINDINGS: /^[ \t]*(?:#{1,6}\s+)?(?:\*\*FINDINGS(?::\*\*|\*\*\s*:)|FINDINGS\s*:)/m,
  CHANGED: /^[ \t]*(?:#{1,6}\s+)?(?:\*\*CHANGED(?::\*\*|\*\*\s*:)|CHANGED\s*:)/m,
  VERIFIED: /^[ \t]*(?:#{1,6}\s+)?(?:\*\*VERIFIED(?::\*\*|\*\*\s*:)|VERIFIED\s*:)/m,
  UNVERIFIED: /^[ \t]*(?:#{1,6}\s+)?(?:\*\*UNVERIFIED(?::\*\*|\*\*\s*:)|UNVERIFIED\s*:)/m
};
var MAX_PREAMBLE_LINES = 8;
var MAX_PREAMBLE_CHARS = 600;
function resolveSummaryType(permission) {
  if (permission === "read-only") return SUMMARY_TYPES.READ_ONLY;
  if (permission === "workspace-write" || permission === "auto" || permission === "full-access") {
    return SUMMARY_TYPES.IMPLEMENTATION;
  }
  return null;
}
function appendSummaryContract(task, { permission } = {}) {
  const base = typeof task === "string" ? task : String(task ?? "");
  const type = resolveSummaryType(permission) ?? SUMMARY_TYPES.IMPLEMENTATION;
  if (type === SUMMARY_TYPES.READ_ONLY) {
    if (CONTRACT_HEADER_LINE_RE.VERDICT.test(base) && CONTRACT_HEADER_LINE_RE.FINDINGS.test(base)) return base;
    return base.trim() === "" ? READ_ONLY_CONTRACT : `${base.replace(/\s+$/, "")}

${READ_ONLY_CONTRACT}`;
  }
  if (CONTRACT_HEADER_LINE_RE.CHANGED.test(base) && CONTRACT_HEADER_LINE_RE.VERIFIED.test(base) && CONTRACT_HEADER_LINE_RE.UNVERIFIED.test(base)) {
    return base;
  }
  return base.trim() === "" ? IMPLEMENTATION_CONTRACT : `${base.replace(/\s+$/, "")}

${IMPLEMENTATION_CONTRACT}`;
}
function extractFenceBlock(lines, startIdx) {
  const openMatch = lines[startIdx].trim().match(FENCE_OPEN_RE);
  if (!openMatch) return null;
  const fence = openMatch[1];
  const fenceChar = fence[0];
  const closeRe = new RegExp(`^${fenceChar}{${fence.length},}[ \\t]*$`);
  for (let i = startIdx + 1; i < lines.length; i++) {
    if (closeRe.test(lines[i].trim())) {
      return { innerLines: lines.slice(startIdx + 1, i), endIdx: i };
    }
  }
  return null;
}
function normalizeSectionItems(rawItems) {
  if (rawItems.length === 0) return { items: [], hasEntry: false };
  const cleaned = [];
  let sawNone = false;
  for (const entry of rawItems) {
    const value = entry.trim();
    if (!value) continue;
    if (NONE_RE.test(value)) {
      sawNone = true;
    } else {
      cleaned.push(value);
    }
  }
  if (cleaned.length === 0 && !sawNone) return { items: [], hasEntry: false };
  return { items: cleaned, hasEntry: true };
}
function parseSummaryBlockAt(lines, firstIdx, permission) {
  const firstHeader = matchHeader(lines[firstIdx].trim());
  if (!firstHeader) return null;
  let expectedType = resolveSummaryType(permission);
  if (expectedType === null) {
    if (READ_ONLY_KEYS.has(firstHeader.key)) expectedType = SUMMARY_TYPES.READ_ONLY;
    else if (IMPLEMENTATION_KEYS.has(firstHeader.key)) expectedType = SUMMARY_TYPES.IMPLEMENTATION;
    else return null;
  }
  const allowedKeys = expectedType === SUMMARY_TYPES.READ_ONLY ? READ_ONLY_KEYS : IMPLEMENTATION_KEYS;
  if (!allowedKeys.has(firstHeader.key)) {
    return null;
  }
  const sections = /* @__PURE__ */ new Map();
  let currentKey = null;
  let lastLineIdx = firstIdx - 1;
  for (let i = firstIdx; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmedLine = rawLine.trim();
    if (trimmedLine === "") {
      let nextIdx = i + 1;
      while (nextIdx < lines.length && lines[nextIdx].trim() === "") nextIdx++;
      if (nextIdx >= lines.length) break;
      const nextTrimmed = lines[nextIdx].trim();
      const nextHeader = matchHeader(nextTrimmed);
      if (nextHeader && allowedKeys.has(nextHeader.key)) continue;
      if (currentKey && currentKey !== "VERDICT" && LIST_ITEM_RE.test(lines[nextIdx])) continue;
      break;
    }
    if (/^(?:[-*_]){3,}$/.test(trimmedLine)) break;
    const headerMatch = matchHeader(trimmedLine);
    if (headerMatch) {
      const key = headerMatch.key;
      if (!allowedKeys.has(key) || sections.has(key)) break;
      currentKey = key;
      const inline = headerMatch.inline;
      const bucket2 = [];
      if (inline) {
        const listInLine = inline.match(LIST_ITEM_RE);
        bucket2.push(listInLine ? listInLine[1].trim() : inline);
      }
      sections.set(key, bucket2);
      lastLineIdx = i;
      continue;
    }
    if (!currentKey) break;
    if (currentKey === "VERDICT") {
      const bucket2 = sections.get("VERDICT");
      if (bucket2.length === 0 && !LIST_ITEM_RE.test(rawLine) && !trimmedLine.startsWith("#")) {
        bucket2.push(trimmedLine);
        lastLineIdx = i;
        continue;
      }
      break;
    }
    const listMatch = rawLine.match(LIST_ITEM_RE);
    if (listMatch) {
      sections.get(currentKey).push(listMatch[1].trim());
      lastLineIdx = i;
      continue;
    }
    const bucket = sections.get(currentKey);
    if (bucket.length > 0 && /^\s{2,}\S/.test(rawLine)) {
      bucket[bucket.length - 1] = `${bucket[bucket.length - 1]} ${trimmedLine}`;
      lastLineIdx = i;
      continue;
    }
    break;
  }
  const rawBlock = lines.slice(firstIdx, lastLineIdx + 1).join("\n").trim();
  if (expectedType === SUMMARY_TYPES.READ_ONLY) {
    const verdictParts = sections.get("VERDICT") ?? [];
    const verdict = verdictParts.join(" ").trim();
    const findingsRaw = sections.get("FINDINGS");
    if (!verdict || !findingsRaw) return null;
    const findingsNorm = normalizeSectionItems(findingsRaw);
    if (!findingsNorm.hasEntry) return null;
    return {
      type: SUMMARY_TYPES.READ_ONLY,
      verdict,
      findings: findingsNorm.items,
      raw: rawBlock
    };
  }
  const changedRaw = sections.get("CHANGED");
  const verifiedRaw = sections.get("VERIFIED");
  const unverifiedRaw = sections.get("UNVERIFIED");
  if (!changedRaw || !verifiedRaw || !unverifiedRaw) {
    return null;
  }
  const changedNorm = normalizeSectionItems(changedRaw);
  const verifiedNorm = normalizeSectionItems(verifiedRaw);
  const unverifiedNorm = normalizeSectionItems(unverifiedRaw);
  if (!changedNorm.hasEntry || !verifiedNorm.hasEntry || !unverifiedNorm.hasEntry) {
    return null;
  }
  return {
    type: SUMMARY_TYPES.IMPLEMENTATION,
    changed: changedNorm.items,
    verified: verifiedNorm.items,
    unverified: unverifiedNorm.items,
    raw: rawBlock
  };
}
function parseWorkerSummary(text2, { permission } = {}) {
  if (typeof text2 !== "string" || text2.trim() === "") {
    return { summary: null, summary_missing: true };
  }
  const normalized = text2.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  let preambleLines = 0;
  let preambleChars = 0;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed === "") continue;
    if (FENCE_OPEN_RE.test(trimmed)) {
      const fenced = extractFenceBlock(lines, i);
      if (fenced) {
        let innerFirst = 0;
        while (innerFirst < fenced.innerLines.length && fenced.innerLines[innerFirst].trim() === "") {
          innerFirst++;
        }
        if (innerFirst < fenced.innerLines.length) {
          const parsed = parseSummaryBlockAt(fenced.innerLines, innerFirst, permission);
          if (parsed) return { summary: parsed, summary_missing: false };
        }
      }
      return { summary: null, summary_missing: true };
    }
    if (matchHeader(trimmed)) {
      const parsed = parseSummaryBlockAt(lines, i, permission);
      if (parsed) return { summary: parsed, summary_missing: false };
    }
    preambleLines += 1;
    preambleChars += trimmed.length;
    if (preambleLines > MAX_PREAMBLE_LINES || preambleChars > MAX_PREAMBLE_CHARS) {
      return { summary: null, summary_missing: true };
    }
  }
  return { summary: null, summary_missing: true };
}

// src/result-offload.mjs
var DEFAULT_INLINE_MAX_CHARS = 5e4;
var DEFAULT_OUTPUT_TOKEN_LIMIT = 1500;
var DEFAULT_CHAR_LIMIT = 4e3;
var PARTIAL_RESULT_PREVIEW_LIMIT = 1200;
var REPORT_INDEX_MAX_HEADINGS = 60;
var REPORT_INDEX_TAIL_MAX_CHARS = 600;
var DEFAULT_FS_OPS = {
  existsSync: existsSync5,
  mkdirSync: mkdirSync5,
  readFileSync: readFileSync6,
  unlinkSync: unlinkSync2,
  writeFileSync: writeFileSync4
};
var FALLBACK_ERROR_CODES = /* @__PURE__ */ new Set(["EACCES", "EPERM", "EROFS", "ENOTDIR", "ENOENT", "EINVAL", "EBADF", "EIO"]);
function resolveOffloadLimits(inlineLimit) {
  if (inlineLimit === void 0 || inlineLimit === null) {
    return { tokenLimit: DEFAULT_OUTPUT_TOKEN_LIMIT, charLimit: DEFAULT_CHAR_LIMIT };
  }
  if (!Number.isInteger(inlineLimit) || inlineLimit <= 0) {
    throw new RangeError(`inline_limit must be a positive integer (got ${JSON.stringify(inlineLimit)})`);
  }
  const charLimit = Math.max(1, Math.round(inlineLimit * DEFAULT_CHAR_LIMIT / DEFAULT_OUTPUT_TOKEN_LIMIT));
  return { tokenLimit: inlineLimit, charLimit };
}
function toResultText(result) {
  if (typeof result === "string") return result;
  return result == null ? "" : String(result);
}
function resolveInlineMaxChars(inlineMaxChars) {
  if (!Number.isInteger(inlineMaxChars) || inlineMaxChars < -1) {
    throw new RangeError(
      `inline_max_chars must be an integer >= -1 (got ${JSON.stringify(inlineMaxChars)})`
    );
  }
  return inlineMaxChars;
}
function shouldOffloadResult({ result, tokens, inlineLimit, inlineMaxChars, fullReply } = {}) {
  const text2 = toResultText(result);
  if (fullReply === true || inlineMaxChars === -1) return false;
  if (inlineMaxChars === 0) return true;
  if (inlineMaxChars !== void 0 && inlineMaxChars !== null) {
    const limit = resolveInlineMaxChars(inlineMaxChars);
    return text2.length > limit;
  }
  if (inlineLimit !== void 0 && inlineLimit !== null) {
    const { tokenLimit, charLimit } = resolveOffloadLimits(inlineLimit);
    const outputTokens = typeof tokens?.output === "number" && Number.isFinite(tokens.output) ? tokens.output : null;
    return outputTokens !== null && outputTokens > tokenLimit || text2.length > charLimit;
  }
  return text2.length > DEFAULT_INLINE_MAX_CHARS;
}
function buildReportIndex(markdown, reportPath) {
  const content = String(markdown ?? "");
  const lines = content.split(/\r?\n/);
  const total_chars = content.length;
  const total_lines = lines.length;
  const allHeadings = [];
  let fenceChar = null;
  let fenceLen = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (fenceChar === null) {
      const openMatch = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
      if (openMatch) {
        const marker = openMatch[1];
        const rest = openMatch[2] ?? "";
        const closesSameLine = marker[0] === "`" && rest.includes(marker);
        if (!closesSameLine) {
          fenceChar = marker[0];
          fenceLen = marker.length;
        }
        continue;
      }
    } else {
      const closeMatch = /^\s*(`{3,}|~{3,})\s*$/.exec(line);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLen) {
        fenceChar = null;
        fenceLen = 0;
      }
      continue;
    }
    const headingMatch = /^(#{1,3})\s+(.+?)\s*#*$/.exec(line);
    if (!headingMatch) continue;
    allHeadings.push({
      level: headingMatch[1].length,
      title: headingMatch[2].trim(),
      start_line: i + 1,
      end_line: total_lines
    });
  }
  for (let i = 0; i < allHeadings.length; i += 1) {
    const current = allHeadings[i];
    let next = null;
    for (let j = i + 1; j < allHeadings.length; j += 1) {
      if (allHeadings[j].level <= current.level) {
        next = allHeadings[j];
        break;
      }
    }
    current.end_line = next ? next.start_line - 1 : total_lines;
  }
  const headingsTruncated = allHeadings.length > REPORT_INDEX_MAX_HEADINGS;
  const headings = headingsTruncated ? allHeadings.slice(0, REPORT_INDEX_MAX_HEADINGS) : allHeadings;
  return {
    path: reportPath,
    total_chars,
    total_lines,
    headings,
    ...headingsTruncated ? { headings_truncated: true } : {},
    tail_summary: buildTailSummary(lines)
  };
}
function buildTailSummary(lines) {
  const paragraphs = [];
  let current = [];
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    if (line.trim() === "") {
      if (current.length > 0) {
        paragraphs.push(current.slice().reverse().join("\n"));
        current = [];
        if (paragraphs.length >= 2) break;
      }
      continue;
    }
    current.push(line);
  }
  if (current.length > 0 && paragraphs.length < 2) {
    paragraphs.push(current.slice().reverse().join("\n"));
  }
  const summary = paragraphs.slice().reverse().join("\n\n").trim();
  return summary.length > REPORT_INDEX_TAIL_MAX_CHARS ? summary.slice(0, REPORT_INDEX_TAIL_MAX_CHARS) : summary;
}
function pad2(n) {
  return String(n).padStart(2, "0");
}
function formatReportTimestamp(date3 = /* @__PURE__ */ new Date()) {
  const d = date3 instanceof Date ? date3 : new Date(date3);
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
}
function sanitizeSegment(value, fallback = "item") {
  const cleaned = String(value ?? "").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^\.+/, "").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return cleaned || fallback;
}
function workspaceSlug(cwd) {
  const resolved = resolve3(String(cwd || process.cwd()));
  const base = sanitizeSegment(basename3(resolved) || "workspace", "workspace").slice(0, 40);
  const hash = createHash("sha256").update(resolved).digest("hex").slice(0, 8);
  return `${base}-${hash}`;
}
function resolveReportTarget({ cwd, reportDir } = {}) {
  const workDir = resolve3(String(cwd || process.cwd()));
  const defaultDir = resolve3(workDir, ".dsh-reports");
  const configured2 = typeof reportDir === "string" ? reportDir.trim() : "";
  const targetDir = configured2 ? resolve3(workDir, configured2) : defaultDir;
  return {
    workDir,
    targetDir,
    isDefaultDotReports: targetDir === defaultDir
  };
}
function resolveFallbackReportsRoot({ fallbackRoot, env, homeDir } = {}) {
  if (typeof fallbackRoot === "string" && fallbackRoot.trim() !== "") {
    return resolve3(fallbackRoot.trim());
  }
  const home = homeDir ?? env?.HOME ?? env?.USERPROFILE ?? homedir5();
  return join7(resolve3(home), ".config", "dsh-crew", "reports");
}
function isGitWorkspace(workDir, fsOps = DEFAULT_FS_OPS) {
  let cur = resolve3(String(workDir || process.cwd()));
  for (; ; ) {
    try {
      if (fsOps.existsSync(join7(cur, ".git"))) return true;
    } catch {
      return false;
    }
    const parent = dirname6(cur);
    if (parent === cur) return false;
    cur = parent;
  }
}
function ensureGitignoreHasReports(workDir, fsOps = DEFAULT_FS_OPS, { permission = null } = {}) {
  const gitignorePath = join7(workDir, ".gitignore");
  if (permission === "read-only") return { updated: false, path: gitignorePath };
  if (!isGitWorkspace(workDir, fsOps)) return { updated: false, path: gitignorePath };
  const lstat = fsOps.lstatSync ?? nodeFs["lstatSync"];
  const renameFn = fsOps.renameSync ?? renameSync3;
  const tmpPath = join7(workDir, `.gitignore.dsh-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.tmp`);
  try {
    if (fsOps.existsSync(gitignorePath)) {
      const st = lstat(gitignorePath);
      if (st.isSymbolicLink() || !st.isFile()) return { updated: false, path: gitignorePath };
      const existing = fsOps.readFileSync(gitignorePath, "utf8");
      const lines = existing.split(/\r?\n/).map((line) => line.trim());
      if (lines.some((line) => /^\/?\.dsh-reports\/?$/.test(line))) {
        return { updated: false, path: gitignorePath };
      }
      const prefix = existing.length === 0 || existing.endsWith("\n") ? "" : "\n";
      const next = `${existing}${prefix}.dsh-reports/
`;
      if (fsOps === DEFAULT_FS_OPS || typeof fsOps.renameSync === "function") {
        fsOps.writeFileSync(tmpPath, next, "utf8");
        renameFn(tmpPath, gitignorePath);
      } else {
        fsOps.writeFileSync(gitignorePath, next, "utf8");
      }
      return { updated: true, path: gitignorePath };
    }
    try {
      fsOps.writeFileSync(gitignorePath, ".dsh-reports/\n", { encoding: "utf8", flag: "wx" });
      return { updated: true, path: gitignorePath };
    } catch (err) {
      if (err?.code === "EEXIST") return { updated: false, path: gitignorePath };
      throw err;
    }
  } catch {
    try {
      fsOps.unlinkSync(tmpPath);
    } catch {
    }
    return { updated: false, path: gitignorePath };
  }
}
function assertDirWritable(dir, fsOps) {
  fsOps.mkdirSync(dir, { recursive: true });
  const probe = join7(dir, `.dsh-write-probe-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  fsOps.writeFileSync(probe, "", { flag: "wx" });
  try {
    fsOps.unlinkSync(probe);
  } catch {
  }
}
function isWriteFallbackError(err) {
  if (!err) return false;
  if (FALLBACK_ERROR_CODES.has(err.code)) return true;
  return /EACCES|EPERM|EROFS|permission denied|read-only/i.test(String(err.message ?? err));
}
function describeBlockedAction(blockedAction) {
  if (blockedAction == null) return null;
  if (typeof blockedAction === "string") {
    const trimmed = blockedAction.trim();
    return trimmed === "" ? null : trimmed.replace(/\s+/g, " ");
  }
  try {
    const json = JSON.stringify(blockedAction);
    if (typeof json === "string") return json;
  } catch {
  }
  return String(blockedAction).replace(/\s+/g, " ");
}
function formatReportMarkdown(job, { summaryMissing } = {}) {
  const tokens = job?.tokens ?? {};
  const lines = [
    `# DSH Worker Report: ${job?.id ?? "unknown"}`,
    "",
    `- status: ${job?.status ?? "unknown"}`,
    `- stopReason: ${job?.stopReason ?? "none"}`,
    `- tier: ${job?.tier ?? "n/a"}`,
    `- model: ${job?.model ?? "n/a"}`,
    `- provider: ${job?.provider ?? "n/a"}`,
    `- effort: ${job?.effort ?? "n/a"}`,
    `- mode: ${job?.mode ?? "n/a"}`,
    `- permission: ${job?.permission ?? "n/a"}`,
    `- effective_sandbox_mode: ${job?.effective_sandbox_mode ?? "n/a"}`,
    `- preset: ${job?.preset ?? "n/a"}`,
    `- cwd: ${job?.cwd ?? "n/a"}`
  ];
  if (job?.sessionId) lines.push(`- sessionId: ${job.sessionId}`);
  if (job?.turnIndex != null) lines.push(`- turnIndex: ${job.turnIndex}`);
  lines.push(
    `- tokens: input=${tokens.input ?? 0}, output=${tokens.output ?? 0}, reasoning=${tokens.reasoning ?? 0}`,
    `- toolCalls: ${job?.toolCalls ?? 0}`,
    `- startedAt: ${job?.startedAt ?? "n/a"}`,
    `- endedAt: ${job?.endedAt ?? "n/a"}`,
    `- summary_missing: ${Boolean(summaryMissing)}`
  );
  if (job?.durationMs != null) lines.push(`- durationMs: ${job.durationMs}`);
  if (job?.lastTool) lines.push(`- lastTool: ${job.lastTool}`);
  if (job?.lastEventAt) lines.push(`- lastEventAt: ${job.lastEventAt}`);
  if (job?.dispose_timed_out != null) lines.push(`- dispose_timed_out: ${Boolean(job.dispose_timed_out)}`);
  const blockedAction = describeBlockedAction(job?.blockedAction);
  if (blockedAction) lines.push(`- blockedAction: ${blockedAction}`);
  if (Number(job?.approvalDenials) > 0) {
    lines.push(`- approvalDenials: ${job.approvalDenials}`);
    if (Array.isArray(job?.deniedApprovals) && job.deniedApprovals.length > 0) {
      const rendered = job.deniedApprovals.map((entry) => describeBlockedAction(entry)).filter(Boolean);
      if (rendered.length > 0) {
        lines.push("- deniedApprovals:", ...rendered.map((item) => `  - ${item}`));
      }
    }
  }
  if (Array.isArray(job?.modifiedFiles) && job.modifiedFiles.length > 0) {
    lines.push("- modifiedFiles:", ...job.modifiedFiles.map((file) => `  - ${file}`));
  }
  if (job?.error) lines.push(`- error: ${job.error}`);
  lines.push("", "## Full Output", "");
  const body = typeof job?.result === "string" ? job.result : job?.result == null ? "" : String(job.result);
  lines.push(body || "_No output captured._", "");
  return lines.join("\n");
}
function writeReportWithFallback({
  job,
  markdown,
  reportDir,
  fallbackRoot,
  env,
  homeDir,
  now,
  fsOps = DEFAULT_FS_OPS
}) {
  const stamp = formatReportTimestamp(now);
  const safeId = sanitizeSegment(job?.id, "job");
  const fileName = `${stamp}-${safeId}.md`;
  const { workDir, targetDir, isDefaultDotReports } = resolveReportTarget({ cwd: job?.cwd, reportDir });
  const primaryPath = join7(targetDir, fileName);
  try {
    assertDirWritable(targetDir, fsOps);
    fsOps.writeFileSync(primaryPath, markdown, "utf8");
    if (isDefaultDotReports) ensureGitignoreHasReports(workDir, fsOps, { permission: job?.permission ?? null });
    return { reportPath: primaryPath, usedFallback: false };
  } catch (err) {
    if (!isWriteFallbackError(err)) throw err;
  }
  const fbRoot = resolveFallbackReportsRoot({ fallbackRoot, env, homeDir });
  const fbDir = join7(fbRoot, workspaceSlug(workDir));
  const fbPath = join7(fbDir, fileName);
  fsOps.mkdirSync(dirname6(fbPath), { recursive: true });
  fsOps.writeFileSync(fbPath, markdown, "utf8");
  return { reportPath: fbPath, usedFallback: true };
}
function offloadWorkerResult(view, options = {}) {
  if (!view || typeof view !== "object" || view.status === "running" || !view.id) {
    return view;
  }
  const { inlineLimit, inlineMaxChars, fullReply = false } = options;
  const targetView = view.cwd == null && options.cwd != null ? { ...view, cwd: options.cwd } : view;
  const noOffload = fullReply === true || inlineMaxChars === -1;
  const rawResult = toResultText(view.result);
  const { summary, summary_missing } = parseWorkerSummary(rawResult, { permission: view.permission });
  const isSuccess = view.status === "done";
  const exceedsLimit = shouldOffloadResult({
    result: rawResult,
    tokens: view.tokens,
    inlineLimit,
    inlineMaxChars,
    fullReply
  });
  if (isSuccess && !exceedsLimit) {
    return {
      ...view,
      summary,
      summary_missing
    };
  }
  const markdown = formatReportMarkdown(targetView, { summaryMissing: summary_missing });
  const { reportPath } = writeReportWithFallback({
    job: targetView,
    markdown,
    reportDir: options.reportDir,
    fallbackRoot: options.fallbackRoot,
    env: options.env,
    homeDir: options.homeDir,
    now: options.now,
    fsOps: options.fsOps
  });
  const reportIndex = buildReportIndex(markdown, reportPath);
  const out = {
    ...view,
    report_path: reportPath,
    report_index: reportIndex,
    summary,
    summary_missing
  };
  if (noOffload) {
    return out;
  }
  if (isSuccess) {
    delete out.result;
    return out;
  }
  let positiveCharCap;
  if (inlineMaxChars > 0) {
    positiveCharCap = inlineMaxChars;
  } else if (inlineMaxChars === 0) {
    positiveCharCap = DEFAULT_INLINE_MAX_CHARS;
  } else if (inlineLimit !== void 0 && inlineLimit !== null) {
    positiveCharCap = resolveOffloadLimits(inlineLimit).charLimit;
  } else {
    positiveCharCap = DEFAULT_INLINE_MAX_CHARS;
  }
  const previewCap = Math.min(positiveCharCap, PARTIAL_RESULT_PREVIEW_LIMIT);
  if (typeof out.result === "string" && out.result.length > previewCap) {
    out.result = `${out.result.slice(0, previewCap)}\u2026 [truncated; see report_path / report_index]`;
  }
  return out;
}

// src/mcp/dispatch-helpers.mjs
import { isAbsolute as isAbsolute2 } from "node:path";
var MAX_POLL_SLICE_SECONDS = 60;
var HUB_JOB_ID_RE = /^hub-[A-Za-z0-9._-]+$/;
function isValidHubJobId(jobId) {
  if (typeof jobId !== "string") return false;
  if (!HUB_JOB_ID_RE.test(jobId)) return false;
  return !jobId.includes("..");
}
var REPORT_DIR_CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/;
function validateReportDir(reportDir) {
  if (reportDir === void 0 || reportDir === null) return { ok: true, value: "" };
  if (typeof reportDir !== "string") return { ok: false, error: "report_dir must be a string" };
  if (reportDir === "") return { ok: true, value: "" };
  if (REPORT_DIR_CONTROL_RE.test(reportDir)) {
    return { ok: false, error: "report_dir must not contain control characters" };
  }
  const trimmed = reportDir.trim();
  if (trimmed === "") return { ok: true, value: "" };
  if (isAbsolute2(trimmed) || /^[A-Za-z]:/.test(trimmed) || trimmed.startsWith("\\\\") || trimmed.startsWith("/") || trimmed.startsWith("\\")) {
    return { ok: false, error: "report_dir must be a relative subdirectory inside the workspace" };
  }
  const parts = trimmed.replace(/\\/g, "/").split("/");
  if (parts.some((p) => p === "..")) {
    return { ok: false, error: 'report_dir must not traverse outside the workspace (".." is forbidden)' };
  }
  return { ok: true, value: trimmed };
}
function sanitizeInlineMaxChars(value) {
  if (value === void 0 || value === null) return void 0;
  if (typeof value !== "number" || !Number.isInteger(value) || value < -1) return void 0;
  return value;
}
function quoteWatchToken(text2) {
  const value = String(text2 ?? "");
  return /[\s"'`$&|;<>()^%]/.test(value) ? `"${value.replace(/(["$`])/g, "\\$1")}"` : value;
}
function buildWatchCommand(watchScript, ids, pinnedUrl) {
  const hubIds = (Array.isArray(ids) ? ids : []).filter(
    (id) => typeof id === "string" && id.startsWith("hub-")
  );
  if (hubIds.length === 0) return null;
  const script = quoteWatchToken(watchScript);
  const pin = typeof pinnedUrl === "string" && pinnedUrl !== "" ? ` --hub-url ${quoteWatchToken(pinnedUrl)}` : "";
  return `node ${script} --job ${quoteWatchToken(hubIds.join(","))} --mode any --coalesce 0 --deadline 0${pin}`;
}
function hubFields(hubInfo) {
  return hubInfo ? { hub_target: hubInfo.kind ?? null, hub_url: redactHubUrl(hubInfo.url) } : {};
}
function buildHubPayload(item, { orchestrator, cfg, persistent = false }) {
  const { perm, merged } = item;
  return {
    task: item.taskWithContract,
    tier: item.tier,
    effort: item.effort,
    cwd: item.workDir,
    ...typeof merged.workspace_id === "string" && merged.workspace_id.trim() !== "" ? { workspace_id: merged.workspace_id.trim() } : {},
    source: orchestrator,
    preset: item.effectivePreset,
    permission: perm.permission,
    allow_concurrent_cwd: item.allowConcurrent,
    maxPermission: perm.childMaxPermission,
    ...item.binding,
    ...persistent ? { persistent: true } : {},
    report_dir: cfg.report_dir,
    inline_max_chars: merged.inline_max_chars !== void 0 ? merged.inline_max_chars : cfg.inline_max_chars,
    ...merged.inline_limit === void 0 ? {} : { inline_limit: merged.inline_limit },
    ...merged.full_reply === void 0 ? {} : { full_reply: merged.full_reply },
    stall_timeout_sec: merged.stall_timeout_sec ?? cfg.stall_timeout_sec,
    on_approval: merged.on_approval ?? cfg.on_approval,
    max_steps: merged.max_steps !== void 0 ? merged.max_steps : cfg.max_steps,
    max_output_tokens: merged.max_output_tokens !== void 0 ? merged.max_output_tokens : cfg.max_output_tokens,
    origin_chain: item.origin.chain,
    origin_depth: item.origin.depth
  };
}
function resultOptionsFor(item, sessionConfig2) {
  return {
    inline_limit: item.merged.inline_limit,
    inline_max_chars: item.merged.inline_max_chars,
    full_reply: item.merged.full_reply,
    sessionConfig: sessionConfig2
  };
}
function buildWaitFailurePayload({
  err,
  jobId = null,
  jobIds = null,
  sessionId = null,
  hubInfo = null,
  results = null,
  watchScript = null
}) {
  const ids = Array.isArray(jobIds) && jobIds.length > 0 ? jobIds : typeof jobId === "string" && jobId !== "" ? [jobId] : [];
  const watchCmd = watchScript && ids.length > 0 ? buildWatchCommand(watchScript, ids, hubInfo?.url) : null;
  return {
    ok: false,
    error: `hub wait failed after dispatch was accepted: ${err?.message ?? String(err)}`,
    code: "HUB_WAIT_FAILED",
    retryable: true,
    ...jobId ? { job_id: jobId } : {},
    ...ids.length > 0 ? { job_ids: ids } : {},
    ...sessionId ? { session_id: sessionId } : {},
    ...hubFields(hubInfo),
    ...Array.isArray(results) && results.length > 0 ? { partial_results: results } : {},
    ...watchCmd ? { watch_cmd: watchCmd } : {},
    note: "The job(s) were already accepted by the Hub and locks stay tracked until settled or confirmed gone. Use watch_cmd or dsh_worker_result to retrieve results."
  };
}

// src/paths.mjs
import { isAbsolute as isAbsolute3, resolve as resolve4, posix, win32 } from "node:path";
function isAbsoluteCwd(cwd) {
  if (typeof cwd !== "string" || cwd === "") return false;
  return posix.isAbsolute(cwd) || win32.isAbsolute(cwd);
}
function resolveWorkerCwd(cwd, base = process.cwd()) {
  if (cwd === void 0 || cwd === null || cwd === "" || cwd === "." || cwd === "current") return resolve4(base);
  if (isAbsoluteCwd(cwd)) return canonicalCwd(cwd);
  return resolve4(base, cwd);
}
function isWinDriveOrUnc(p) {
  return /^[a-zA-Z]:[\\/]/.test(p) || /^\\\\[^\\/]/.test(p) || /^\/\/[^\\/]+[\\/][^\\/]/.test(p);
}
function canonicalCwd(cwd) {
  if (typeof cwd === "string" && cwd.startsWith("/") && !isWinDriveOrUnc(cwd)) {
    return process.platform === "win32" ? posix.normalize(cwd) : resolve4(cwd);
  }
  if (isAbsolute3(cwd)) return resolve4(cwd);
  if (win32.isAbsolute(cwd)) return win32.normalize(cwd);
  return posix.normalize(cwd);
}

// src/mcp/dispatch-validate.mjs
function hasWorkerName(value) {
  return typeof value === "string" && value.trim() !== "";
}
function applyTierPolicy(tier, cfg) {
  if (cfg.tier_policy === "flash-only") return "flash";
  if (cfg.tier_policy === "pro-only") return "pro";
  return tier ?? cfg.default_tier;
}
function prepareCliDispatch({ worker, profile, task, permission, allowConcurrentCwd }) {
  if (permission !== void 0) {
    throw new Error(`worker=${JSON.stringify(worker)} CLI profile cannot enforce DSH sandbox permission=${JSON.stringify(permission)}; omit permission or omit worker=`);
  }
  const ceiling = readMaxPermission();
  if (profile?.bypassesPermissions && ceiling !== void 0 && PERMISSION_LEVEL[ceiling] < PERMISSION_LEVEL["full-access"]) {
    throw new PermissionError(
      `worker=${JSON.stringify(worker)} external CLI bypasses tool permissions (equivalent to "full-access"), which exceeds DSH_CREW_MAX_PERMISSION="${ceiling}"`,
      "permission-ceiling-exceeded"
    );
  }
  return appendSummaryContract(task, { permission: allowConcurrentCwd ? "read-only" : "workspace-write" });
}
function validateDispatchItems({
  args,
  rawItems,
  batch,
  sharedKeys,
  sessionConfig: sessionConfig2,
  globalConfig: globalConfig2,
  codedRefusal: codedRefusal2,
  errorText: errorText2,
  bindingRefusal
}) {
  const hasPersistentFields = (value) => Object.hasOwn(value ?? {}, "persistent") || Object.hasOwn(value ?? {}, "session_id");
  const validatedItems = [];
  for (let index = 0; index < rawItems.length; index += 1) {
    const source = rawItems[index];
    if (batch && hasPersistentFields(source)) {
      return { refusal: codedRefusal2("persistent and session_id are not supported on task items", "PERSISTENT_BATCH_UNSUPPORTED") };
    }
    const merged = Object.fromEntries(sharedKeys.filter((key) => source[key] !== void 0 || args[key] !== void 0).map((key) => [key, source[key] !== void 0 ? source[key] : args[key]]));
    const task = source.task ?? args.task;
    if (typeof task !== "string" || task.trim() === "") {
      return { refusal: codedRefusal2("every task item requires a non-empty task string", "INVALID_SWARM_ARGS") };
    }
    const workDir = resolveWorkerCwd(merged.cwd);
    const allowConcurrent = !!merged.allow_concurrent_cwd;
    const effort = merged.effort ?? sessionConfig2.default_effort;
    const timeout = merged.timeout_seconds ?? sessionConfig2.default_timeout_seconds;
    const worker = hasWorkerName(merged.worker) ? merged.worker.trim() : void 0;
    let profile = null;
    let perm = null;
    let tier = null;
    let binding = null;
    let taskWithContract;
    if (worker) {
      try {
        profile = resolveProfile(worker);
      } catch (err) {
        return { refusal: codedRefusal2(err?.message ?? String(err), "INVALID_WORKER_PROFILE") };
      }
      try {
        taskWithContract = prepareCliDispatch({
          worker,
          profile,
          task,
          permission: merged.permission,
          allowConcurrentCwd: allowConcurrent
        });
      } catch (err) {
        if (err instanceof PermissionError) {
          return { refusal: codedRefusal2(err.message, err.code === "invalid-max-permission" ? "INVALID_MAX_PERMISSION" : "PERMISSION_CEILING_EXCEEDED") };
        }
        return { refusal: codedRefusal2(err?.message ?? String(err), "INVALID_SWARM_ARGS") };
      }
    } else {
      const rawTier = merged.tier;
      if (rawTier !== void 0 && !isKnownTier(rawTier, globalConfig2)) {
        return {
          refusal: codedRefusal2(
            `unknown tier ${JSON.stringify(rawTier)} (expected: ${listKnownTiers(globalConfig2).join(", ")})`,
            "INVALID_TIER",
            {
              requested_tier: rawTier,
              available_tiers: listKnownTiers(globalConfig2),
              custom_tiers: describeCustomTiers(globalConfig2)
            }
          )
        };
      }
      tier = applyTierPolicy(rawTier, sessionConfig2);
      if (!isKnownTier(tier, globalConfig2)) {
        return {
          refusal: codedRefusal2(
            `unknown tier ${JSON.stringify(tier)} (expected: ${listKnownTiers(globalConfig2).join(", ")})`,
            "INVALID_TIER",
            {
              requested_tier: tier,
              available_tiers: listKnownTiers(globalConfig2),
              custom_tiers: describeCustomTiers(globalConfig2)
            }
          )
        };
      }
      const rawProvider = source.provider !== void 0 ? source.provider : args.provider;
      const rawModel = source.model !== void 0 ? source.model : args.model;
      const bound = resolveTierBinding(tier, sessionConfig2);
      binding = {
        provider: rawProvider !== void 0 ? typeof rawProvider === "string" ? rawProvider.trim() : "" : bound.provider,
        model: rawModel !== void 0 ? typeof rawModel === "string" ? rawModel.trim() : "" : bound.model
      };
      if (!isBindingAllowed(binding, globalConfig2)) {
        return { refusal: errorText2(bindingRefusal(binding, globalConfig2, { tier })) };
      }
      if ((rawProvider !== void 0 || rawModel !== void 0) && (binding.provider !== bound.provider || binding.model !== bound.model)) {
        return {
          refusal: errorText2(bindingRefusal(binding, globalConfig2, {
            tier,
            reason: "direct provider/model overrides are not allowed on dsh_swarm_worker; select an allowed tier instead"
          }))
        };
      }
      try {
        perm = resolveWorkerPermission({ permission: merged.permission, allowConcurrentCwd: allowConcurrent });
      } catch (err) {
        if (err instanceof PermissionError) {
          return { refusal: codedRefusal2(err.message, err.code === "invalid-max-permission" ? "INVALID_MAX_PERMISSION" : "PERMISSION_DENIED") };
        }
        throw err;
      }
      taskWithContract = appendSummaryContract(task, { permission: perm.permission });
    }
    const effectivePreset = worker ? null : resolveEffectivePreset({
      preset: merged.preset,
      tier,
      permission: perm.permission,
      config: sessionConfig2
    });
    const presetExplicit = typeof merged.preset === "string" && merged.preset.trim() !== "" ? merged.preset.trim() : null;
    validatedItems.push({
      index,
      task,
      taskWithContract,
      workDir,
      allowConcurrent,
      effort,
      timeout,
      worker,
      profile,
      perm,
      tier,
      binding,
      effectivePreset,
      presetExplicit,
      merged
    });
  }
  return { items: validatedItems };
}

// src/cli-workers.mjs
import { spawn as spawn2 } from "node:child_process";
var STALL_SECONDS = 120;
var DEFAULT_TIMEOUT_MS = 18e5;
var SIGKILL_GRACE_MS = 2e3;
var EXIT_DRAIN_GRACE_MS = 500;
var CANCEL_SETTLE_GRACE_MS = 2500;
var PUBLISH_MIN_INTERVAL_MS = 2e3;
var RAW_LINE_CAP = 300;
var STDERR_TAIL_BYTES = 4096;
var nextCliId = 1;
function killGroup(child) {
  const pid = child?.pid;
  if (!Number.isInteger(pid) || pid <= 0) return;
  if (process.platform === "win32") {
    try {
      const tk = spawn2("taskkill", ["/PID", String(pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true
      });
      let fellBack = false;
      const fallbackKill = () => {
        if (fellBack) return;
        fellBack = true;
        try {
          child.kill();
        } catch {
        }
      };
      tk.on("error", fallbackKill);
      tk.on("exit", (code) => {
        if (code !== 0) fallbackKill();
      });
      tk.unref?.();
    } catch {
      try {
        child.kill();
      } catch {
      }
    }
    return;
  }
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
  }
  const t = setTimeout(() => {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
    }
  }, SIGKILL_GRACE_MS);
  t.unref?.();
  const clearKillTimer = () => clearTimeout(t);
  child.once?.("exit", clearKillTimer);
  child.once?.("close", clearKillTimer);
}
function usageToTokens(u) {
  return {
    input: (u?.input_tokens ?? 0) + (u?.cache_read_input_tokens ?? 0),
    output: u?.output_tokens ?? 0,
    reasoning: u?.thinking_tokens ?? 0
  };
}
function setTokensFromUsage(job, u) {
  job.tokens = usageToTokens(u);
}
function addTokensFromUsage(job, u) {
  const t = usageToTokens(u);
  job.tokens.input += t.input;
  job.tokens.output += t.output;
  job.tokens.reasoning += t.reasoning;
}
function buildArgs(profile, task, timeoutMs, effortOverride) {
  if (profile.backend === "agy") {
    const timeoutSec = Math.ceil(timeoutMs / 1e3);
    const args = [
      "--print",
      task,
      "--output-format",
      "stream-json",
      "--dangerously-skip-permissions",
      "--mode",
      "accept-edits",
      "--print-timeout",
      `${timeoutSec + 15}s`
      // self-exit backstop above our deadline
    ];
    if (profile.model) args.push("--model", profile.model);
    if (effortOverride && profile.effortMap?.[effortOverride]) {
      args.push("--effort", profile.effortMap[effortOverride]);
    }
    return args;
  }
  if (profile.backend === "grok") {
    const args = [
      "-p",
      task,
      "--output-format",
      "streaming-messages-json",
      "--include-partial-messages",
      "--permission-mode",
      "bypassPermissions"
    ];
    if (profile.model) args.push("--model", profile.model);
    return args;
  }
  throw new Error(`no CLI adapter for backend "${profile.backend}"`);
}
function makeLineHandler(profile, job) {
  if (profile.backend === "agy") return handleAgyLine;
  if (profile.backend === "grok") return handleGrokLine;
  throw new Error(`no CLI adapter for backend "${profile.backend}"`);
}
function handleAgyLine(job, line, msg) {
  const ev = msg.event;
  if (ev === "init") {
    job.permissionMode = msg.init?.permission_mode ?? null;
    job.toolCount = msg.init?.tools?.length ?? 0;
    return;
  }
  if (ev === "step_update") {
    const s = msg.step_update ?? {};
    job.turn = s.step_index ?? job.turn;
    job.step = (s.step_index ?? 0) + 1;
    if (s.step_type === "agent_response" && typeof s.text_delta === "string") {
      job._text = (job._text ?? "") + s.text_delta;
    }
    if (s.usage) addTokensFromUsage(job, s.usage);
    return;
  }
  if (ev === "result") {
    const r = msg.result ?? {};
    job._agyStatus = r.status ?? null;
    if (typeof r.response === "string") job.result = r.response;
    if (r.usage) setTokensFromUsage(job, r.usage);
    if (r.status && r.status !== "SUCCESS") job.error = `agy result status: ${r.status}`;
    return;
  }
  if (ev === "error") {
    job.error = msg.error ?? JSON.stringify(msg);
    return;
  }
}
function handleGrokLine(job, line, msg) {
  if (msg.type === "system" && msg.subtype === "init") {
    job.permissionMode = msg.permissionMode ?? null;
    job.modelUsed = msg.model ?? null;
    job.toolCount = msg.tools?.length ?? 0;
    return;
  }
  if (msg.type === "stream_event") {
    const e = msg.event ?? {};
    switch (e.type) {
      case "message_start":
        job._msgText = "";
        break;
      case "content_block_delta": {
        const d = e.delta ?? {};
        if (d.type === "text_delta" && typeof d.text === "string") job._msgText = (job._msgText ?? "") + d.text;
        break;
      }
      case "message_delta": {
        if (e.usage) job._msgUsage = e.usage;
        if (e.delta?.stop_reason) job._stopReason = e.delta.stop_reason;
        break;
      }
    }
    return;
  }
  if (msg.type === "assistant" && msg.message) {
    const m = msg.message;
    const text2 = (m.content ?? []).filter((c) => c?.type === "text" && typeof c.text === "string").map((c) => c.text).join("");
    if (text2) job._msgText = text2;
    if (m.usage) job._msgUsage = m.usage;
    if (m.stop_reason) job._stopReason = m.stop_reason;
    return;
  }
  if (msg.type === "result") {
    job._grokIsError = !!msg.is_error;
    if (typeof msg.result === "string") job.result = msg.result;
    if (msg.usage) setTokensFromUsage(job, msg.usage);
    if (msg.is_error) {
      job.error = String(msg.errors?.[0] ?? `grok result error (${msg.subtype})`).slice(0, 400);
    }
    return;
  }
  if (msg.type === "error") {
    job.error = msg.error?.message ?? JSON.stringify(msg.error);
    return;
  }
}
function armStallTimer(job) {
  clearTimeout(job._stallTimer);
  job._stallTimer = setTimeout(() => {
    if (job.status !== "running") return;
    job.liveness = "stalled";
    publishStatus();
  }, STALL_SECONDS * 1e3);
  job._stallTimer.unref?.();
}
function touchActivity(job) {
  const now = Date.now();
  job.activity.events += 1;
  job.activity.lastEventAt = new Date(now).toISOString();
  job.liveness = "active";
  armStallTimer(job);
  if (now - (job._lastPublishAt ?? 0) >= PUBLISH_MIN_INTERVAL_MS) {
    job._lastPublishAt = now;
    publishStatus();
  }
}
function settle(job, { status, error: error2, stopReason }) {
  if (job._settled) return;
  job._settled = true;
  job._releaseCwdLock?.();
  job._releaseCwdLock = null;
  clearTimeout(job._timer);
  clearTimeout(job._stallTimer);
  clearTimeout(job._exitDrainTimer);
  job._exitDrainTimer = null;
  if (job.status === "cancelled") {
    job.stopReason ??= "cancelled";
  } else {
    job.status = status;
    if (error2 !== void 0) job.error = job.error ?? error2;
    if (stopReason !== void 0) job.stopReason = job.stopReason ?? stopReason;
  }
  job.endedAt = (/* @__PURE__ */ new Date()).toISOString();
  publishStatus();
  for (const w of job.waiters.splice(0)) w();
}
async function startCliJob({ worker, task, cwd, timeoutMs = DEFAULT_TIMEOUT_MS, source = "api", effort, origin = null, allowConcurrentCwd = false }) {
  const profile = typeof worker === "string" ? resolveProfile(worker) : worker;
  const workspace = resolveWorkerCwd(cwd);
  const args = buildArgs(profile, task, timeoutMs, effort);
  const id = `cli-${nextCliId++}-${Date.now().toString(36)}`;
  const startedAt = (/* @__PURE__ */ new Date()).toISOString();
  let releaseLock = null;
  if (!allowConcurrentCwd) {
    releaseLock = acquireCwdLock({ cwd: workspace, jobId: id, backend: profile.backend, mode: "cli", startedAt }).release;
  }
  const job = {
    id,
    backend: profile.backend,
    profile: profile.name,
    mode: "cli",
    tier: profile.name,
    // display: profile name rides the tier column
    model: profile.model ?? "(cli default)",
    effort: (effort && profile.effortMap?.[effort]) ?? profile.effort ?? null,
    task,
    source,
    cwd: workspace,
    status: "running",
    turn: 0,
    step: 0,
    currentTool: null,
    toolCalls: 0,
    tokens: { input: 0, output: 0, reasoning: 0 },
    startedAt,
    endedAt: null,
    origin_depth: origin?.depth ?? null,
    origin_chain: origin?.chain ?? null,
    result: null,
    error: null,
    stopReason: null,
    activity: { events: 0, lastEventAt: null },
    liveness: "starting",
    waiters: [],
    permissionMode: null,
    modelUsed: null,
    toolCount: null,
    _text: "",
    _msgText: "",
    _msgUsage: null,
    _stopReason: null,
    _agyStatus: null,
    _grokIsError: false,
    _rawLines: [],
    _stderrTail: "",
    _timer: null,
    _stallTimer: null,
    _exitDrainTimer: null,
    _lastPublishAt: 0,
    _settled: false,
    _releaseCwdLock: releaseLock
  };
  try {
    registerJob(job);
  } catch (err) {
    releaseLock?.();
    throw err;
  }
  let child;
  try {
    const spawnSpec = prepareSpawnSpec(profile.cli, args, {
      cwd: workspace,
      // Origin guard: the CLI worker inherits the dispatch chain, so a crew
      // instance it starts itself continues the chain (WPC9).
      env: {
        ...process.env,
        ...origin ? { [ORIGIN_CHAIN_ENV]: JSON.stringify(origin.chain), [ORIGIN_DEPTH_ENV]: String(origin.depth) } : {}
      },
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true
    });
    child = spawn2(spawnSpec.command, spawnSpec.args, spawnSpec.options);
  } catch (err) {
    settle(job, {
      status: "failed",
      error: `could not spawn "${profile.cli}": ${err?.message ?? err}`,
      stopReason: "spawn-failed"
    });
    return job;
  }
  job.pid = child.pid;
  job.pgid = child.pid;
  job.harness = {
    child,
    close: async () => {
      killGroup(child);
      if (!job._settled) {
        await new Promise((res) => {
          const t = setTimeout(() => {
            child.stdout?.destroy();
            child.stderr?.destroy();
            settle(job, { status: "cancelled", stopReason: "cancelled" });
            res();
          }, CANCEL_SETTLE_GRACE_MS);
          t.unref?.();
          const done = () => {
            clearTimeout(t);
            res();
          };
          job.waiters.push(done);
        });
      }
    }
  };
  armStallTimer(job);
  job._timer = setTimeout(() => {
    if (job.status !== "running") return;
    job.status = "failed";
    job.stopReason = "timeout";
    job.error = `timed out after ${Math.round(timeoutMs / 1e3)}s (CLI process group killed)`;
    job.liveness = "stalled";
    publishStatus();
    killGroup(child);
    job._timedOut = true;
  }, timeoutMs);
  const handleLine = makeLineHandler(profile, job);
  const processLine = (rawLine) => {
    const line = rawLine.trim();
    if (!line) return;
    job._rawLines.push(line.slice(0, 500));
    if (job._rawLines.length > RAW_LINE_CAP) job._rawLines.splice(0, job._rawLines.length - RAW_LINE_CAP);
    if (job.status !== "running") return;
    touchActivity(job);
    try {
      handleLine(job, line, JSON.parse(line));
    } catch {
    }
  };
  let buf = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      processLine(line);
    }
  });
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    job._stderrTail = (job._stderrTail + chunk).slice(-STDERR_TAIL_BYTES);
  });
  child.on("error", (err) => {
    settle(job, {
      status: "failed",
      error: `could not spawn "${profile.cli}": ${err?.message ?? err} \u2014 is it installed and on PATH?`,
      stopReason: "spawn-failed"
    });
  });
  const finalizeProcess = (code, signal) => {
    if (buf.trim()) {
      processLine(buf);
      buf = "";
    }
    if (job.status === "running") {
      if (job._agyStatus && job._agyStatus !== "SUCCESS") {
        settle(job, { status: "failed", stopReason: job._agyStatus });
      } else if (job._grokIsError) {
        settle(job, { status: "failed", stopReason: "error" });
      } else if (job.result != null && code === 0) {
        job.stopReason = job._stopReason ?? "completed";
        settle(job, { status: "done", stopReason: job.stopReason });
      } else if (job.result != null && code !== 0) {
        settle(job, {
          status: "failed",
          stopReason: job._stopReason ?? `exit code ${code}`,
          error: job._stderrTail.trim().slice(-400) || `CLI exited with code ${code}`
        });
      } else if (code === 0) {
        job.result = job._text || job._msgText || "";
        if (job._msgUsage) addTokensFromUsage(job, job._msgUsage);
        job.stopReason = job._stopReason ?? "completed";
        settle(job, { status: "done", stopReason: job.stopReason });
      } else {
        settle(job, {
          status: "failed",
          stopReason: `exit code ${code}${signal ? ` (signal ${signal})` : ""}`,
          error: job._stderrTail.trim().slice(-400) || `CLI exited with code ${code}`
        });
      }
    } else {
      settle(job, { status: job.status });
    }
  };
  child.on("exit", (code, signal) => {
    if (job._settled || job._exitDrainTimer) return;
    const drainTimer = setTimeout(() => {
      job._exitDrainTimer = null;
      child.stdout?.destroy();
      child.stderr?.destroy();
      finalizeProcess(code, signal);
    }, EXIT_DRAIN_GRACE_MS);
    drainTimer.unref?.();
    job._exitDrainTimer = drainTimer;
  });
  child.on("close", (code, signal) => {
    if (job._exitDrainTimer) {
      clearTimeout(job._exitDrainTimer);
      job._exitDrainTimer = null;
    }
    finalizeProcess(code, signal);
  });
  return job;
}

// src/mcp/dispatch-runners.mjs
async function runPersistentTurn({
  item,
  sessionId,
  sessionPinned,
  targetClient,
  activeHub,
  orchestrator,
  getSessionConfig,
  hubRouter: hubRouter2,
  runWithFreshTarget,
  persistentTurnWatchdogMs: persistentTurnWatchdogMs2,
  watchScript,
  text: text2,
  errorText: errorText2,
  releaseItemLock
}) {
  let spawned;
  let turnSessionId = sessionId;
  let keepLockUntilSettled = false;
  let usedClient = targetClient;
  let usedHub = activeHub;
  const turnTimeoutMs = persistentTurnWatchdogMs2(item.timeout);
  try {
    const base = buildHubPayload(item, { orchestrator, cfg: getSessionConfig(), persistent: sessionId === null });
    const dispatch = {
      ...base,
      ...item.presetExplicit !== null ? { preset: item.presetExplicit } : sessionId === null ? {} : { preset: void 0 },
      ...turnTimeoutMs === void 0 ? {} : { turnTimeoutMs }
    };
    if (sessionId !== null && item.presetExplicit === null) delete dispatch.preset;
    if (sessionId !== null) {
      if (sessionPinned) {
        spawned = await targetClient.sessionTurn(sessionId, dispatch);
      } else {
        const accepted = await runWithFreshTarget(async (client, hubInfo) => ({
          spawned: await client.sessionTurn(sessionId, dispatch),
          client,
          hubInfo
        }));
        spawned = accepted.spawned;
        usedClient = accepted.client;
        usedHub = accepted.hubInfo;
      }
    } else {
      const accepted = await runWithFreshTarget(async (client, hubInfo) => ({
        spawned: await client.spawn(dispatch),
        client,
        hubInfo
      }));
      spawned = accepted.spawned;
      usedClient = accepted.client;
      usedHub = accepted.hubInfo;
    }
    turnSessionId = spawned?.sessionId ?? spawned?.session_id ?? turnSessionId;
    if (turnSessionId) hubRouter2.recordSessionRoute(turnSessionId, usedHub);
    if (!spawned?.id) {
      return { refusal: errorText2({ error: "the hub accepted the persistent dispatch but returned no job id", code: "SESSION_RESUME_FAILED", session_id: turnSessionId }) };
    }
    hubRouter2.registerHubJob(item, spawned, usedHub);
    const got = await usedClient.get(spawned.id, item.timeout);
    hubRouter2.attachOrigin(got, spawned.id);
    if (!Object.hasOwn(got, "result") && Object.hasOwn(spawned, "result")) got.result = spawned.result;
    if (got.status === "running") keepLockUntilSettled = true;
    return { view: got, sessionId: turnSessionId, hubInfo: usedHub };
  } catch (err) {
    if (spawned?.id) {
      try {
        if ((await usedClient.get(spawned.id, 0)).status === "running") keepLockUntilSettled = true;
      } catch (probeErr) {
        if (!isHubJobNotFound(probeErr)) keepLockUntilSettled = true;
      }
      const code2 = typeof err?.code === "string" && /^(SESSION_|INVALID_PERSISTENT|MODEL_NOT_ALLOWED)/.test(err.code) ? err.code : null;
      if (code2 !== null) return { refusal: errorText2({ error: err.message, code: code2, session_id: turnSessionId, job_id: spawned.id, ...hubFields(usedHub) }) };
      return {
        refusal: errorText2(buildWaitFailurePayload({
          err,
          jobId: spawned.id,
          sessionId: turnSessionId,
          hubInfo: usedHub,
          watchScript
        }))
      };
    }
    const code = typeof err?.code === "string" && /^(SESSION_|INVALID_PERSISTENT|MODEL_NOT_ALLOWED)/.test(err.code) ? err.code : null;
    if (code !== null) return { refusal: errorText2({ error: err.message, code, session_id: turnSessionId }) };
    throw err;
  } finally {
    if (!keepLockUntilSettled) releaseItemLock(item);
  }
}
async function startLocalWorkerJob(item, { orchestrator, releaseItemLock }) {
  if (!item.worker) {
    throw new Error('no local DSH worker runtime is available: DSH model routes dispatch only to a Hub (start DSH Desktop / a DSH Web Hub, or enable hub_auto_start), or use worker: "agy" / "grok"');
  }
  releaseItemLock(item);
  return startCliJob({
    worker: item.worker,
    task: item.taskWithContract,
    cwd: item.workDir,
    timeoutMs: item.timeout * 1e3,
    source: orchestrator,
    effort: item.effort,
    origin: item.origin,
    allowConcurrentCwd: item.allowConcurrent
  });
}
async function runOnceJob({
  item,
  orchestrator,
  getSessionConfig,
  hubRouter: hubRouter2,
  runWithFreshTarget,
  bindingRefusal,
  watchScript,
  errorText: errorText2,
  releaseItemLock
}) {
  let keepLockUntilSettled = false;
  if (item.backend === "hub") {
    let spawned;
    let usedClient;
    let usedHub;
    try {
      const accepted = await runWithFreshTarget(async (client, hubInfo) => ({
        spawned: await client.spawn(buildHubPayload(item, { orchestrator, cfg: getSessionConfig() })),
        client,
        hubInfo
      }));
      spawned = accepted.spawned;
      usedClient = accepted.client;
      usedHub = accepted.hubInfo;
      if (!spawned?.id) {
        return { refusal: errorText2({ error: "the hub accepted the dispatch but returned no job id", code: "DISPATCH_NO_JOB_ID" }) };
      }
      hubRouter2.registerHubJob(item, spawned, usedHub);
      const got = await usedClient.get(spawned.id, item.timeout);
      if (!Object.hasOwn(got, "result") && Object.hasOwn(spawned, "result")) got.result = spawned.result;
      hubRouter2.attachOrigin(got, spawned.id);
      if (got.status === "running") keepLockUntilSettled = true;
      return { view: got, hubInfo: usedHub };
    } catch (err) {
      if (spawned?.id) {
        try {
          if ((await usedClient.get(spawned.id, 0)).status === "running") keepLockUntilSettled = true;
        } catch (probeErr) {
          if (!isHubJobNotFound(probeErr)) keepLockUntilSettled = true;
        }
        if (err?.code === "MODEL_NOT_ALLOWED") {
          return { refusal: errorText2(bindingRefusal(item.binding, readGlobalConfig(), { tier: item.tier })) };
        }
        return {
          refusal: errorText2(buildWaitFailurePayload({
            err,
            jobId: spawned.id,
            hubInfo: usedHub,
            watchScript
          }))
        };
      }
      if (err?.code === "MODEL_NOT_ALLOWED") {
        return { refusal: errorText2(bindingRefusal(item.binding, readGlobalConfig(), { tier: item.tier })) };
      }
      throw err;
    } finally {
      if (!keepLockUntilSettled) releaseItemLock(item);
    }
  }
  try {
    const job = await startLocalWorkerJob(item, { orchestrator, releaseItemLock });
    const view = jobView(job);
    hubRouter2.attachOrigin(view, job.id);
    await waitJob(job.id, item.timeout * 1e3);
    const settled = jobView(job, { withResult: true });
    if (settled.status === "running") keepLockUntilSettled = true;
    return { view: settled };
  } finally {
    if (!keepLockUntilSettled) releaseItemLock(item);
  }
}
async function runAllHubBatchWait({
  prepared,
  started,
  ids,
  batchClient,
  batchHub,
  getSessionConfig,
  hubRouter: hubRouter2,
  finalizeWorkerResult: finalizeWorkerResult2,
  watchScript,
  text: text2,
  errorText: errorText2,
  releaseItemLock
}) {
  const latest = new Map(started.map((view) => [view.id, view]));
  const deadline = Date.now() + Math.max(...prepared.map((item) => item.timeout)) * 1e3;
  const releaseSettled = () => {
    for (const item of prepared) {
      const view = latest.get(started[item.index]?.id);
      if (!view || view.status !== "running") releaseItemLock(item);
    }
  };
  const waitClient = batchClient ?? (batchHub ? hub.forBase(batchHub.url) : hub);
  try {
    while ([...latest.values()].some((view) => view.status === "running") && Date.now() < deadline) {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1e3));
      const sliceSec = Math.max(1, Math.min(MAX_POLL_SLICE_SECONDS, remaining));
      const waited = await waitClient.waitJobs({ ids, mode: "all", wait: sliceSec });
      for (const view of waited?.settled ?? []) {
        if (view?.id) latest.set(view.id, hubRouter2.attachOrigin(view, view.id));
      }
      for (const id of waited?.running ?? []) {
        latest.set(id, latest.get(id) ?? { id, status: "running" });
      }
      for (const id of waited?.missing ?? []) latest.delete(id);
      releaseSettled();
    }
  } catch (err) {
    await hubRouter2.reconcileAllHubWait({ ids, latest, activeHub: batchHub, releaseSettled });
    const partial2 = prepared.map((item, index) => {
      const id = started[index]?.id;
      const view = latest.get(id);
      if (!view || view.status === "running") return view ?? { id, status: "unknown", cwd: item.workDir };
      return finalizeWorkerResult2(view, resultOptionsFor(item, getSessionConfig()));
    });
    return errorText2(buildWaitFailurePayload({
      err,
      jobIds: ids,
      hubInfo: batchHub,
      results: partial2,
      watchScript
    }));
  }
  releaseSettled();
  const missingResult = [...latest.entries()].filter(([, view]) => view && view.status !== "running" && !Object.hasOwn(view, "result"));
  if (missingResult.length > 0) {
    await Promise.all(missingResult.map(async ([id]) => {
      try {
        const refetched = await waitClient.get(id, 0);
        if (refetched && refetched.status !== "running") {
          latest.set(id, hubRouter2.attachOrigin(refetched, id));
        }
      } catch {
      }
    }));
  }
  const results = prepared.map((item, index) => {
    const view = latest.get(started[index].id) ?? {
      id: started[index].id,
      status: "failed",
      error: "job is no longer known to the hub",
      cwd: item.workDir
    };
    return view.status === "running" ? { ...view, note: "still running after the batch deadline; fetch dsh_worker_result" } : finalizeWorkerResult2(view, resultOptionsFor(item, getSessionConfig()));
  });
  return text2({ ok: true, results, job_ids: ids, ...hubFields(batchHub) });
}
async function runMixedBatchWait({
  prepared,
  started,
  ids,
  getSessionConfig,
  hubRouter: hubRouter2,
  finalizeWorkerResult: finalizeWorkerResult2,
  text: text2,
  releaseItemLock
}) {
  const results = await Promise.all(prepared.map(async (item, index) => {
    const view = started[index];
    if (!view?.id) {
      releaseItemLock(item);
      return view;
    }
    try {
      const jobPinnedUrl = item.backend === "hub" ? hubRouter2.getJobRouteUrl(view.id) ?? null : null;
      const jobClient = jobPinnedUrl ? hub.forBase(jobPinnedUrl) : hub;
      const current = item.backend === "hub" ? await jobClient.get(view.id, item.timeout) : (await waitJob(view.id, item.timeout * 1e3), jobView(getJob(view.id), { withResult: true }));
      if (current.status !== "running") releaseItemLock(item);
      return current.status === "running" ? { ...hubRouter2.attachOrigin(current, view.id), note: `still running after ${item.timeout}s; fetch dsh_worker_result` } : finalizeWorkerResult2(hubRouter2.attachOrigin(current, view.id), resultOptionsFor(item, getSessionConfig()));
    } catch (err) {
      await hubRouter2.releaseIfSettled(item, view.id, err);
      return { ...view, error: err?.message ?? String(err), retryable: true };
    }
  }));
  return text2({ ok: true, results, job_ids: ids });
}
async function escalateFlashFailureToPro({
  item,
  job,
  syncSessionConfig: syncSessionConfig2,
  acquireDispatchLock,
  runOnce,
  bindingRefusal,
  finalizeWorkerResult: finalizeWorkerResult2,
  text: text2,
  errorText: errorText2
}) {
  const sessionConfig2 = syncSessionConfig2();
  const latestGlobal = readGlobalConfig();
  const proBinding = resolveTierBinding("pro", sessionConfig2);
  if (!isBindingAllowed(proBinding, latestGlobal)) {
    return text2(bindingRefusal(proBinding, latestGlobal, {
      tier: "pro",
      escalation_suppressed: true,
      first_result: finalizeWorkerResult2(job, resultOptionsFor(item, sessionConfig2))
    }));
  }
  const firstError = job.error ?? job.stopReason ?? "unknown failure";
  const proItem = {
    ...item,
    tier: "pro",
    binding: proBinding,
    effectivePreset: resolveEffectivePreset({
      preset: item.merged.preset,
      tier: "pro",
      permission: item.perm?.permission,
      config: sessionConfig2
    }),
    lock: null
  };
  try {
    proItem.lock = await acquireDispatchLock({
      cwd: item.workDir,
      backend: item.backend,
      mode: item.mode,
      allowConcurrent: item.allowConcurrent
    });
  } catch (err) {
    if (err instanceof CwdLockError) return errorText2({ error: err.message, rejected_by: "cwd-lock", holder: err.holder });
    throw err;
  }
  const res = await runOnce(proItem);
  if (res.refusal) return res.refusal;
  const escalatedJob = res.view;
  if (escalatedJob.status === "running") {
    const payload = { ...escalatedJob, escalated: true, note: `escalated to pro, still running after ${item.timeout}s; fetch dsh_worker_result` };
    return text2(item.backend === "hub" ? { ...payload, ...hubFields(res.hubInfo) } : payload);
  }
  const escalated = finalizeWorkerResult2(
    { ...escalatedJob, escalated: true, flash_failure: String(firstError).slice(0, 200) },
    resultOptionsFor(proItem, sessionConfig2)
  );
  return text2(item.backend === "hub" ? { ...escalated, ...hubFields(res.hubInfo) } : escalated);
}

// src/mcp/swarm-dispatch.mjs
function defaultWatchScript() {
  const bundledCandidate = fileURLToPath(new URL("../scripts/dsh-watch.mjs", import.meta.url));
  if (existsSync6(bundledCandidate)) return bundledCandidate;
  return fileURLToPath(new URL("../../scripts/dsh-watch.mjs", import.meta.url));
}
var ORCHESTRATOR = detectOrchestrator();
var INHERITED_ORIGIN = readInheritedOrigin(process.env);
var PERSISTENT_SESSIONS_DISABLED = "persistent sessions are disabled: turn them on with dsh_worker_config({ persistent_sessions: true }) (or the DSH settings panel) and retry. Persistent sessions require the DSH hub.";
var INVALID_PERSISTENT_ARGS = "invalid persistent arguments: pass EITHER persistent: true for the first turn (which creates the session) OR a non-empty session_id for later turns, never both, and never an empty session_id \u2014 an empty id is a resumption request with nothing to resume, so it is refused instead of quietly running a cold one-shot task.";
var PERSISTENT_CLI_UNSUPPORTED = "persistent sessions are not supported for external CLI workers (worker=...): those run a one-shot CLI process with no DSH session to reuse. Omit worker= or leave persistent/session_id unset.";
var PERSISTENT_STANDALONE_UNSUPPORTED = 'persistent sessions need the DSH hub, which is not reachable. Start DSH Desktop / a DSH Web Hub (or enable hub_auto_start: true with hub_target: "auto" or "web" via dsh_worker_config), or use a one-shot dispatch.';
var PERSISTENT_ASYNC_UNSUPPORTED = "persistent sessions are not supported with wait:false: async fan-out always runs one-shot tasks, so a requested session would be unusable. Omit persistent/session_id, or use dsh_swarm_worker with wait:true and persistent:true for a reusable session.";
function text(obj) {
  return { content: [{ type: "text", text: typeof obj === "string" ? obj : JSON.stringify(obj, null, 2) }] };
}
function errorText(obj) {
  return { ...text(obj), isError: true };
}
function codedRefusal(message, code, extra = {}) {
  return errorText({ error: message, code, ...extra });
}
function hasSessionIdArg(value) {
  return value !== void 0 && value !== null;
}
function sessionIdArgOf(value) {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}
function persistentRequested({ persistent, sessionIdArg }) {
  return persistent === true || hasSessionIdArg(sessionIdArg);
}
function checkPersistentArgs({ persistent, sessionIdArg, sessionId, persistentSessionsEnabled }) {
  if (!persistentSessionsEnabled) return codedRefusal(PERSISTENT_SESSIONS_DISABLED, "PERSISTENT_SESSIONS_DISABLED");
  if (typeof persistent === "boolean" && hasSessionIdArg(sessionIdArg) || hasSessionIdArg(sessionIdArg) && sessionId === null) {
    return codedRefusal(INVALID_PERSISTENT_ARGS, "INVALID_PERSISTENT_ARGS");
  }
  return null;
}
function modelNotAllowedRefusal(binding, globalConfig2, extra = {}) {
  const allowed = configuredBindings(globalConfig2);
  return {
    error: `model route ${binding?.provider ?? "(none)"}/${binding?.model ?? "(none)"} is not configured for dsh-crew-x workers; allowed routes: ${formatAllowedBindings(globalConfig2).join(", ") || "(none)"}`,
    code: "MODEL_NOT_ALLOWED",
    requested: binding,
    allowed_bindings: allowed,
    ...extra
  };
}
function persistentTurnWatchdogMs(timeoutSeconds) {
  const seconds = Number(timeoutSeconds);
  if (!Number.isFinite(seconds) || seconds <= 0) return void 0;
  const marginMs = Math.max(12e4, Math.round(seconds * 0.1) * 1e3);
  return Math.round(seconds * 1e3) + marginMs;
}
function originRefusal(res) {
  return errorText({ error: `dispatch refused by origin guard: ${res.error.reason}`, ...res.error });
}
function dispatchDisabled() {
  return errorText({
    error: "worker dispatch is disabled for this session (set via dsh_worker_config). Report this to the user instead of doing the task yourself."
  });
}
var settledReportTimestamps = /* @__PURE__ */ new Map();
function finalizeWorkerResult(view, { inline_limit, inline_max_chars, full_reply, sessionConfig: sessionConfig2 } = {}) {
  if (!view || typeof view !== "object" || view.status === "running" || !view.id) return view;
  const rawInlineMaxChars = inline_max_chars !== void 0 ? inline_max_chars : inline_limit !== void 0 ? void 0 : sessionConfig2?.inline_max_chars;
  const effectiveInlineMaxChars = sanitizeInlineMaxChars(rawInlineMaxChars);
  const reportDir = sessionConfig2?.report_dir ?? "";
  const dirKey = `${view.id}\0${reportDir}`;
  let now = settledReportTimestamps.get(dirKey);
  if (!now) {
    if (settledReportTimestamps.size >= 500) {
      settledReportTimestamps.delete(settledReportTimestamps.keys().next().value);
    }
    now = /* @__PURE__ */ new Date();
    settledReportTimestamps.set(dirKey, now);
  }
  if (typeof view.report_path === "string" && view.report_path.trim() !== "") {
    const out = { ...view };
    const rawResult = typeof view.result === "string" ? view.result : view.result == null ? "" : String(view.result);
    if (out.summary_missing === true && rawResult.trim() !== "") {
      const reparsed = parseWorkerSummary(rawResult, { permission: view.permission });
      if (!reparsed.summary_missing && reparsed.summary) {
        out.summary = reparsed.summary;
        out.summary_missing = false;
      }
    }
    if (full_reply === true || effectiveInlineMaxChars === -1) return out;
    if (view.status === "done") {
      if (shouldOffloadResult({ result: rawResult, tokens: view.tokens, inlineLimit: inline_limit, inlineMaxChars: effectiveInlineMaxChars, fullReply: full_reply })) {
        delete out.result;
      }
      return out;
    }
    let positiveCharCap;
    if (effectiveInlineMaxChars > 0) positiveCharCap = effectiveInlineMaxChars;
    else if (effectiveInlineMaxChars === 0) positiveCharCap = DEFAULT_INLINE_MAX_CHARS;
    else if (inline_limit !== void 0 && inline_limit !== null) positiveCharCap = resolveOffloadLimits(inline_limit).charLimit;
    else positiveCharCap = DEFAULT_INLINE_MAX_CHARS;
    const previewCap = Math.min(positiveCharCap, PARTIAL_RESULT_PREVIEW_LIMIT);
    if (typeof out.result === "string" && out.result.length > previewCap) {
      out.result = `${out.result.slice(0, previewCap)}\u2026 [truncated; see report_path / report_index]`;
    }
    return out;
  }
  return offloadWorkerResult(view, {
    inlineLimit: inline_limit,
    inlineMaxChars: effectiveInlineMaxChars,
    fullReply: full_reply,
    reportDir,
    now
  });
}
function createSwarmDispatcher({
  getSessionConfig,
  syncSessionConfig: syncSessionConfig2,
  hubRouter: hubRouter2,
  sharedKeys,
  watchScript = defaultWatchScript(),
  allowedBindingsHelper
}) {
  const bindingRefusal = (binding, globalConfig2, extra = {}) => allowedBindingsHelper ? allowedBindingsHelper(binding, globalConfig2, extra) : modelNotAllowedRefusal(binding, globalConfig2, extra);
  async function acquireDispatchLock({ cwd, backend, mode, allowConcurrent }) {
    return acquireCwdLockWithSelfHeal({
      cwd,
      jobId: null,
      backend,
      mode,
      startedAt: (/* @__PURE__ */ new Date()).toISOString(),
      allowConcurrent,
      isHolderStale: hubRouter2.holderIsStale
    });
  }
  return async function dispatchSwarmWorker2(args) {
    const hasTask = args.task !== void 0;
    const hasTasks = args.tasks !== void 0;
    if (hasTask === hasTasks || hasTasks && args.tasks.length === 0) {
      return codedRefusal("pass exactly one of task (a non-empty string) or tasks (a non-empty array)", "INVALID_SWARM_ARGS");
    }
    const batch = hasTasks;
    const hasPersistentFields = (value) => Object.hasOwn(value ?? {}, "persistent") || Object.hasOwn(value ?? {}, "session_id");
    const topPersistentFields = hasPersistentFields(args);
    if (batch && (topPersistentFields || args.tasks.some(hasPersistentFields))) {
      return codedRefusal("persistent and session_id are only valid for one blocking task, never tasks[] or a task item", "PERSISTENT_BATCH_UNSUPPORTED");
    }
    if (!batch && args.wait === false && topPersistentFields) {
      return codedRefusal(PERSISTENT_ASYNC_UNSUPPORTED, "PERSISTENT_ASYNC_UNSUPPORTED");
    }
    let sessionConfig2 = syncSessionConfig2();
    if (!sessionConfig2.enabled) return dispatchDisabled();
    const wait = args.wait ?? (args.persistent === true || hasSessionIdArg(args.session_id));
    const sessionIdArg = batch ? void 0 : args.session_id;
    const sessionId = sessionIdArgOf(sessionIdArg);
    const persistentMode = !batch && persistentRequested({ persistent: args.persistent, sessionIdArg });
    if (persistentMode) {
      const refused = checkPersistentArgs({
        persistent: args.persistent,
        sessionIdArg,
        sessionId,
        persistentSessionsEnabled: sessionConfig2.persistent_sessions
      });
      if (refused) return refused;
      if (hasWorkerName(args.worker)) return codedRefusal(PERSISTENT_CLI_UNSUPPORTED, "PERSISTENT_CLI_UNSUPPORTED");
    }
    const globalConfig2 = readGlobalConfig();
    sessionConfig2 = syncSessionConfig2();
    const rawItems = batch ? args.tasks : [{ ...args, tasks: void 0, wait: void 0, persistent: void 0, session_id: void 0 }];
    const validation = validateDispatchItems({
      args,
      rawItems,
      batch,
      sharedKeys,
      sessionConfig: sessionConfig2,
      globalConfig: globalConfig2,
      codedRefusal,
      errorText,
      bindingRefusal
    });
    if (validation.refusal) return validation.refusal;
    const validatedItems = validation.items;
    const depthLimit = sessionConfig2.origin_depth_limit ?? DEFAULT_ORIGIN_DEPTH_LIMIT;
    const withOrigins = [];
    for (const validated of validatedItems) {
      const backend = validated.worker ? validated.profile.backend : "hub";
      const mode = validated.worker ? "cli" : "hub";
      const origin = extendOrigin({ inherited: INHERITED_ORIGIN, backend, cwd: validated.workDir, source: ORCHESTRATOR, depthLimit });
      if (!origin.ok) return originRefusal(origin);
      withOrigins.push({ ...validated, origin: origin.origin, backend, mode, lock: null });
    }
    const needsDshMode = withOrigins.some((item) => !item.worker);
    const sessionPinned = persistentMode && sessionId !== null && hubRouter2.hasSessionRoute(sessionId);
    let activeHub = null;
    if (needsDshMode) {
      activeHub = await hubRouter2.resolveDispatchHub(sessionId, sessionPinned);
      if (!activeHub) {
        const diagnostics = getLastProbeDiagnostics();
        if (persistentMode) {
          return codedRefusal(
            PERSISTENT_STANDALONE_UNSUPPORTED,
            "PERSISTENT_STANDALONE_UNSUPPORTED",
            diagnostics.length > 0 ? { hub_diagnostics: diagnostics } : {}
          );
        }
        const guidanceMsg = 'DSH worker dispatch needs a Hub, but no DSH hub is reachable. Start DSH Desktop or a DSH Web Hub and retry; OR enable hub_auto_start: true (with hub_target: "auto" or "web") via dsh_worker_config so the next dispatch may auto-start a Managed Web Hub; OR dispatch a CLI worker with worker: "agy" or "grok", which needs no Hub.';
        return codedRefusal(guidanceMsg, "HUB_UNAVAILABLE", {
          mode: sessionConfig2.mode,
          hub_target: sessionConfig2.hub_target,
          hub_auto_start: sessionConfig2.hub_auto_start,
          ...diagnostics.length > 0 ? { hub_diagnostics: diagnostics } : {}
        });
      }
    }
    let targetClient = activeHub ? hub.forBase(activeHub.url) : null;
    const bindHub = (hubInfo) => {
      activeHub = hubInfo;
      targetClient = hubInfo ? hub.forBase(hubInfo.url) : null;
      return hubInfo;
    };
    const runWithFreshTarget = (fn) => hubRouter2.runWithDrainingRetry(
      { initialHub: activeHub, onRebind: bindHub },
      fn
    );
    const prepared = [];
    const acquiredLocks = [];
    try {
      for (const item of withOrigins) {
        item.lock = await acquireDispatchLock({
          cwd: item.workDir,
          backend: item.backend,
          mode: item.mode,
          allowConcurrent: item.allowConcurrent
        });
        acquiredLocks.push(item.lock);
        prepared.push(item);
      }
    } catch (err) {
      for (const lock of acquiredLocks.reverse()) lock.release();
      if (err instanceof CwdLockError) return errorText({ error: err.message, rejected_by: "cwd-lock", holder: err.holder });
      throw err;
    }
    const releaseItemLock = (item) => item.lock?.release();
    const releaseAllLocks = () => hubRouter2.releaseLocksForNoJobId(prepared);
    const runOnce = (item) => runOnceJob({
      item,
      orchestrator: ORCHESTRATOR,
      getSessionConfig,
      hubRouter: hubRouter2,
      runWithFreshTarget,
      bindingRefusal,
      watchScript,
      errorText,
      releaseItemLock
    });
    if (persistentMode) {
      const res = await runPersistentTurn({
        item: prepared[0],
        sessionId,
        sessionPinned,
        targetClient,
        activeHub,
        orchestrator: ORCHESTRATOR,
        getSessionConfig,
        hubRouter: hubRouter2,
        runWithFreshTarget,
        persistentTurnWatchdogMs,
        watchScript,
        text,
        errorText,
        releaseItemLock
      });
      if (res.refusal) return res.refusal;
      const withSession = { ...res.view, session_id: res.sessionId ?? null };
      if (withSession.status === "running") {
        return text({
          ...withSession,
          ...hubFields(res.hubInfo),
          note: `still running after ${prepared[0].timeout}s; fetch dsh_worker_result, then continue this session with session_id`
        });
      }
      return text({ ...finalizeWorkerResult(withSession, resultOptionsFor(prepared[0], getSessionConfig())), ...hubFields(res.hubInfo) });
    }
    const enqueueSingle = async (item) => {
      if (item.backend !== "hub") {
        const job = await startLocalWorkerJob(item, { orchestrator: ORCHESTRATOR, releaseItemLock });
        return { view: jobView(job), hubInfo: null };
      }
      const accepted = await runWithFreshTarget(async (client, hubInfo2) => ({
        spawned: await client.spawn(buildHubPayload(item, { orchestrator: ORCHESTRATOR, cfg: getSessionConfig() })),
        hubInfo: hubInfo2
      }));
      const { spawned, hubInfo } = accepted;
      if (!spawned?.id) {
        hubRouter2.releaseLocksForNoJobId(item);
        throw Object.assign(new Error("the hub accepted the dispatch but returned no job id"), { code: "DISPATCH_NO_JOB_ID" });
      }
      return { view: hubRouter2.registerHubJob(item, spawned, hubInfo), hubInfo };
    };
    if (!batch && !wait) {
      let queued;
      try {
        queued = await enqueueSingle(prepared[0]);
      } catch (err) {
        releaseItemLock(prepared[0]);
        if (err instanceof CwdLockError) return errorText({ error: err.message, rejected_by: "cwd-lock", holder: err.holder });
        return errorText({ error: err?.message ?? String(err), ...err?.code ? { code: err.code } : {} });
      }
      const view = queued.view;
      const ids2 = [view.id];
      const watchCmd = buildWatchCommand(watchScript, ids2, prepared[0].backend === "hub" ? queued.hubInfo?.url : void 0);
      const payload = {
        ok: true,
        jobs: [view],
        job_ids: ids2,
        ...watchCmd ? { watch_cmd: watchCmd } : {},
        id: view.id,
        job: view
      };
      return text(prepared[0].backend === "hub" ? { ...payload, ...hubFields(queued.hubInfo) } : payload);
    }
    if (!batch) {
      const item = prepared[0];
      const res = await runOnce(item);
      if (res.refusal) return res.refusal;
      const job = res.view;
      if (job.status === "running") {
        const payload = { ...job, note: `still running after ${item.timeout}s; fetch dsh_worker_result` };
        return text(item.backend === "hub" ? { ...payload, ...hubFields(res.hubInfo) } : payload);
      }
      sessionConfig2 = syncSessionConfig2();
      if (job.status === "failed" && sessionConfig2.escalate_on_failure && !item.worker && item.tier === "flash" && sessionConfig2.tier_policy !== "flash-only") {
        return escalateFlashFailureToPro({
          item,
          job,
          syncSessionConfig: syncSessionConfig2,
          acquireDispatchLock,
          runOnce,
          bindingRefusal,
          finalizeWorkerResult,
          text,
          errorText
        });
      }
      const done = finalizeWorkerResult(job, resultOptionsFor(item, sessionConfig2));
      return text(item.backend === "hub" ? { ...done, ...hubFields(res.hubInfo) } : done);
    }
    const allHub = prepared.every((item) => item.backend === "hub");
    let started;
    let batchClient = null;
    let batchHub = null;
    if (allHub) {
      try {
        const accepted = await runWithFreshTarget(async (client, hubInfo) => {
          const views = prepared.length === 1 ? [await client.spawn(buildHubPayload(prepared[0], { orchestrator: ORCHESTRATOR, cfg: getSessionConfig() }))] : await client.spawnBatch(prepared.map((item) => buildHubPayload(item, { orchestrator: ORCHESTRATOR, cfg: getSessionConfig() })));
          return { views, client, hubInfo };
        });
        started = accepted.views;
        batchClient = accepted.client;
        batchHub = accepted.hubInfo;
        if (!Array.isArray(started) || started.length !== prepared.length || started.some((view) => !view?.id)) {
          releaseAllLocks();
          return codedRefusal("the hub accepted the batch but returned an incomplete job list", "DISPATCH_NO_JOB_ID");
        }
      } catch (err) {
        releaseAllLocks();
        if (err?.code) return errorText({ error: err.message, code: err.code });
        throw err;
      }
      started = started.map((view, index) => hubRouter2.registerHubJob(prepared[index], view, batchHub));
    } else {
      started = await Promise.all(prepared.map(async (item) => {
        try {
          if (item.backend === "hub") {
            const { spawned, itemHub } = await runWithFreshTarget(async (client, hubInfo) => ({
              spawned: await client.spawn(buildHubPayload(item, { orchestrator: ORCHESTRATOR, cfg: getSessionConfig() })),
              itemHub: hubInfo
            }));
            if (!spawned?.id) {
              hubRouter2.releaseLocksForNoJobId(item);
              return { error: "the hub accepted the dispatch but returned no job id", code: "DISPATCH_NO_JOB_ID", cwd: item.workDir };
            }
            return hubRouter2.registerHubJob(item, spawned, itemHub);
          }
          const job = await startLocalWorkerJob(item, { orchestrator: ORCHESTRATOR, releaseItemLock });
          return jobView(job);
        } catch (err) {
          releaseItemLock(item);
          if (err instanceof CwdLockError) return { error: err.message, rejected_by: "cwd-lock", holder: err.holder, cwd: item.workDir };
          return { error: err?.message ?? String(err), ...err?.code ? { code: err.code } : {}, cwd: item.workDir };
        }
      }));
    }
    const ids = started.map((view) => view?.id).filter((id) => typeof id === "string" && id !== "");
    const hubUrls = /* @__PURE__ */ new Set();
    for (let i = 0; i < started.length; i += 1) {
      const id = started[i]?.id;
      if (typeof id === "string" && id.startsWith("hub-")) {
        const u = hubRouter2.getJobRouteUrl(id);
        if (u) hubUrls.add(u);
      }
    }
    const sharedHubUrl = allHub && batchHub ? batchHub.url : hubUrls.size === 1 ? [...hubUrls][0] : null;
    if (!wait) {
      const watchCmd = buildWatchCommand(watchScript, ids, sharedHubUrl);
      const payload = {
        ok: true,
        jobs: started,
        job_ids: ids,
        ...watchCmd ? { watch_cmd: watchCmd } : {},
        ...started.length === 1 ? { id: started[0]?.id, job: started[0] } : {}
      };
      return text(allHub && batchHub ? { ...payload, ...hubFields(batchHub) } : payload);
    }
    if (allHub) {
      return runAllHubBatchWait({
        prepared,
        started,
        ids,
        batchClient,
        batchHub,
        getSessionConfig,
        hubRouter: hubRouter2,
        finalizeWorkerResult,
        watchScript,
        text,
        errorText,
        releaseItemLock
      });
    }
    return runMixedBatchWait({
      prepared,
      started,
      ids,
      getSessionConfig,
      hubRouter: hubRouter2,
      finalizeWorkerResult,
      text,
      releaseItemLock
    });
  };
}

// src/server.mjs
var server = new McpServer({ name: "dsh-crew-x", version: "0.8.0" });
var tierSchema = external_exports.string().min(1).optional().describe("flash|pro|custom (opt-in)");
var effortSchema = external_exports.enum(["off", "high", "max"]).optional().describe("off|high|max (agy:low/med/high)");
var workerSchema = external_exports.string().optional().describe("opt-in CLI agy|grok (bypass perm; no perm arg)");
var allowConcurrentCwdSchema = external_exports.boolean().optional().describe("def:false; ro only");
var permissionSchema = external_exports.enum(PERMISSIONS).optional().describe("def:workspace-write; full-access=opt-in");
var presetSchema = external_exports.string().optional().describe("Hub preset");
var inlineLimitSchema = external_exports.number().int().positive().optional().describe("def:1500 tok");
var fullReplySchema = external_exports.boolean().optional().describe("Full body");
var stallTimeoutSecSchema = external_exports.number().int().min(0).max(7200).optional().describe("def:180; 0=off");
var onApprovalSchema = external_exports.enum(["abort", "wait", "deny"]).optional().describe("def:abort");
var maxStepsSchema = external_exports.number().int().positive().nullable().optional();
var maxOutputTokensSchema = external_exports.number().int().positive().nullable().optional();
var inlineMaxCharsSchema = external_exports.number().int().min(-1).optional().describe("0=offload,-1=full");
var sessionOverrides = /* @__PURE__ */ Object.create(null);
function buildSessionConfig(base, overrides) {
  const safeOverrides = { ...overrides };
  delete safeOverrides.custom_tiers;
  return {
    enabled: base.enabled ?? true,
    default_tier: base.default_tier,
    default_effort: base.default_effort,
    mode: base.mode,
    default_timeout_seconds: base.default_timeout_seconds,
    tier_policy: base.tier_policy,
    escalate_on_failure: base.escalate_on_failure,
    preset_flash: base.preset_flash ?? "default",
    preset_pro: base.preset_pro ?? "default",
    preset_readonly: base.preset_readonly ?? "",
    report_dir: base.report_dir ?? "",
    flash_provider: base.flash_provider ?? "",
    flash_model: base.flash_model ?? "",
    pro_provider: base.pro_provider ?? "",
    pro_model: base.pro_model ?? "",
    origin_depth_limit: base.origin_depth_limit ?? DEFAULT_ORIGIN_DEPTH_LIMIT,
    hub_target: base.hub_target ?? "auto",
    hub_auto_start: base.hub_auto_start ?? true,
    hub_idle_shutdown_sec: base.hub_idle_shutdown_sec ?? 300,
    hub_profile: base.hub_profile ?? "web",
    hub_boot_timeout_sec: base.hub_boot_timeout_sec ?? 60,
    persistent_sessions: base.persistent_sessions ?? false,
    stall_timeout_sec: base.stall_timeout_sec ?? 180,
    on_approval: base.on_approval ?? "abort",
    max_steps: base.max_steps ?? null,
    max_output_tokens: base.max_output_tokens ?? null,
    inline_max_chars: base.inline_max_chars ?? 5e4,
    ...safeOverrides,
    // MCP sessions cannot self-authorize or override custom_tiers.
    custom_tiers: normalizeCustomTiers(base.custom_tiers)
  };
}
var sessionConfig = buildSessionConfig(readGlobalConfig(), sessionOverrides);
function syncSessionConfig() {
  Object.assign(sessionConfig, buildSessionConfig(readGlobalConfig(), sessionOverrides));
  return sessionConfig;
}
var depthLimitNow = () => sessionConfig.origin_depth_limit ?? DEFAULT_ORIGIN_DEPTH_LIMIT;
var WATCH_SCRIPT = fileURLToPath2(new URL("../scripts/dsh-watch.mjs", import.meta.url));
var hubRouter = createHubRouter({ getConfig: () => sessionConfig });
var swarmSharedShape = {
  tier: tierSchema,
  effort: effortSchema,
  worker: workerSchema,
  cwd: external_exports.string().optional(),
  workspace_id: external_exports.string().min(1).refine((v) => v.trim() !== "", "workspace_id must not be blank").optional().describe("Hub Workspace v3 id (keeps cwd)"),
  timeout_seconds: external_exports.number().int().positive().max(7200).optional(),
  allow_concurrent_cwd: allowConcurrentCwdSchema,
  permission: permissionSchema,
  preset: presetSchema,
  inline_limit: inlineLimitSchema,
  inline_max_chars: inlineMaxCharsSchema,
  full_reply: fullReplySchema,
  stall_timeout_sec: stallTimeoutSecSchema,
  on_approval: onApprovalSchema,
  max_steps: maxStepsSchema,
  max_output_tokens: maxOutputTokensSchema
};
var swarmTaskItemSchema = external_exports.object({
  task: external_exports.string().min(1),
  ...swarmSharedShape
}).passthrough();
var swarmWorkerShape = {
  task: external_exports.string().min(1).optional(),
  wait: external_exports.boolean().optional().describe("def:false; persist=true"),
  // Shared fields precede tasks so JSON Schema anchors reusable definitions at
  // the top level; task items reference them instead of making top-level $refs.
  ...swarmSharedShape,
  tasks: external_exports.array(swarmTaskItemSchema).optional(),
  persistent: external_exports.boolean().optional().describe("Create session"),
  session_id: external_exports.string().optional().describe("Resume session")
};
var swarmWorkerSchema = external_exports.object(swarmWorkerShape).passthrough();
var dispatchSwarmWorker = createSwarmDispatcher({
  getSessionConfig: () => sessionConfig,
  syncSessionConfig,
  hubRouter,
  sharedKeys: Object.keys(swarmSharedShape),
  watchScript: WATCH_SCRIPT
});
server.registerTool("dsh_swarm_worker", {
  title: "Dispatch worker(s)",
  description: 'Dispatch task or tasks[] (atomic cwd-lock). wait:false->job_ids/watch_cmd; wait:true waits. worker="agy"|"grok" (opt-in, bypass perm) skips Hub/tiers, rejects permission=. No provider/model overrides. persistent/session_id: single hub-only blocking turn (needs persistent_sessions). Close via dsh_session_close.',
  inputSchema: swarmWorkerSchema
}, dispatchSwarmWorker);
server.registerTool("dsh_worker_probe", {
  title: "Probe route",
  description: "No-op probe for an allowed route via Hub (never auto-starts).",
  inputSchema: { tier: external_exports.string().min(1).optional(), provider: external_exports.string().optional(), model: external_exports.string().optional() }
}, async ({ tier, provider, model }) => {
  try {
    syncSessionConfig();
    const globalConfig2 = readGlobalConfig();
    const requestedTier = tier ?? sessionConfig.default_tier;
    if (!isKnownTier(requestedTier, globalConfig2)) {
      return codedRefusal(
        `unknown tier ${JSON.stringify(requestedTier)} (expected: ${listKnownTiers(globalConfig2).join(", ")})`,
        "INVALID_TIER",
        {
          requested_tier: requestedTier,
          available_tiers: listKnownTiers(globalConfig2),
          custom_tiers: describeCustomTiers(globalConfig2),
          tool_call_verified: false
        }
      );
    }
    const bound = resolveTierBinding(requestedTier, sessionConfig);
    const target = { provider: provider?.trim() || bound.provider, model: model?.trim() || bound.model };
    if (!isBindingAllowed(target, globalConfig2)) {
      return errorText(modelNotAllowedRefusal(target, globalConfig2, { tool_call_verified: false }));
    }
    let activeHub = await hubRouter.resolveTarget(false);
    if (!activeHub) {
      const diagnostics = getLastProbeDiagnostics();
      return text({
        status: "hub_unavailable",
        tool_call_verified: false,
        ...diagnostics.length > 0 ? { hub_diagnostics: diagnostics } : {}
      });
    }
    const result = await hubRouter.runWithDrainingRetry(
      { initialHub: activeHub, onRebind: (fresh) => {
        activeHub = fresh;
      }, allowAutoStart: false },
      (client) => client.probe(target)
    );
    return text({ ...result, hub_target: activeHub?.kind ?? null, hub_url: activeHub ? redactHubUrl(activeHub.url) : null });
  } catch (err) {
    return codedRefusal(err?.message ?? String(err), err?.code ?? "PROBE_FAILED", { tool_call_verified: false });
  }
});
var BINDING_OVERRIDE_KEYS = ["flash_provider", "flash_model", "pro_provider", "pro_model"];
server.registerTool("dsh_worker_config", {
  title: "Worker config",
  description: 'Read/set session-only config (reset:true restores globals). provider/model must match allowed_bindings ("" clears). Folds available_providers unless include_providers:true. Never auto-starts.',
  inputSchema: {
    enabled: external_exports.boolean().optional(),
    default_tier: external_exports.enum(["flash", "pro"]).optional(),
    default_effort: external_exports.enum(["off", "high", "max"]).optional(),
    mode: external_exports.enum(["auto", "hub"]).optional().describe("def:auto (hub)"),
    default_timeout_seconds: external_exports.number().int().positive().max(7200).optional(),
    tier_policy: external_exports.enum(["auto", "flash-only", "pro-only"]).optional(),
    escalate_on_failure: external_exports.boolean().optional().describe("flash->pro once"),
    preset_flash: external_exports.string().optional(),
    preset_pro: external_exports.string().optional(),
    preset_readonly: external_exports.string().optional().describe('""=tier preset'),
    report_dir: external_exports.string().optional().describe('rel dir; no ".."'),
    flash_provider: external_exports.string().optional(),
    flash_model: external_exports.string().optional(),
    pro_provider: external_exports.string().optional(),
    pro_model: external_exports.string().optional(),
    origin_depth_limit: external_exports.number().int().min(1).max(32).optional().describe("def:3"),
    stall_timeout_sec: stallTimeoutSecSchema,
    on_approval: onApprovalSchema,
    max_steps: maxStepsSchema,
    max_output_tokens: maxOutputTokensSchema,
    inline_max_chars: inlineMaxCharsSchema,
    persistent_sessions: external_exports.boolean().optional().describe("def:false"),
    // ---------- hub routing (v0.4.0) ----------
    hub_target: external_exports.enum(["auto", "desktop", "web"]).optional().describe("web=managed/env"),
    hub_auto_start: external_exports.boolean().optional().describe("def:true"),
    hub_idle_shutdown_sec: external_exports.number().int().min(0).max(86400).optional().describe("def:300; 0=off"),
    hub_profile: external_exports.string().min(1).max(64).regex(HUB_PROFILE_RE, HUB_PROFILE_ERROR).refine(isValidHubProfile, HUB_PROFILE_ERROR).optional().describe('def:web; no ".."'),
    hub_boot_timeout_sec: external_exports.number().int().min(1).max(120).optional().describe("def:60"),
    include_providers: external_exports.boolean().optional().describe("def:false; full list"),
    reset: external_exports.boolean().optional().describe("Restore globals")
  }
}, async ({ reset, include_providers, ...patch }) => {
  syncSessionConfig();
  const draftOverrides = reset ? {} : { ...sessionOverrides };
  for (const [key, value] of Object.entries(patch)) {
    if (key === "custom_tiers") continue;
    if (value !== void 0) draftOverrides[key] = value;
  }
  if (Object.hasOwn(patch, "report_dir") && patch.report_dir !== void 0) {
    const checked = validateReportDir(patch.report_dir);
    if (!checked.ok) {
      return codedRefusal(checked.error, "INVALID_REPORT_DIR");
    }
    draftOverrides.report_dir = checked.value;
  }
  const globalConfig2 = readGlobalConfig();
  const candidateConfig = buildSessionConfig(globalConfig2, draftOverrides);
  const touchesBindings = reset === true || BINDING_OVERRIDE_KEYS.some((key) => Object.hasOwn(patch, key));
  if (touchesBindings) {
    const defaultTierConfig = { ...globalConfig2, custom_tiers: [] };
    const rejectedBindings = TIERS.map((tier) => ({ tier, ...resolveTierBinding(tier, candidateConfig) })).filter((binding) => !isBindingAllowed(binding, defaultTierConfig));
    if (rejectedBindings.length > 0) {
      return errorText(modelNotAllowedRefusal(rejectedBindings[0], defaultTierConfig, {
        rejected_bindings: rejectedBindings,
        bindings: describeBindings(sessionConfig)
      }));
    }
  }
  if (reset) for (const key of Object.keys(sessionOverrides)) delete sessionOverrides[key];
  Object.assign(sessionOverrides, draftOverrides);
  syncSessionConfig();
  const resolved = await hubRouter.resolveTarget(false);
  const reachable = Boolean(resolved);
  const hubDiagnostics = reachable ? [] : getLastProbeDiagnostics();
  const activeHubUrl = reachable ? redactHubUrl(resolved.url) : null;
  const providersRes = reachable ? await hub.forBase(resolved.url).providers() : null;
  const available = providersRes && !providersRes.unavailable ? providersRes.providers : null;
  const providersUnavailable = Boolean(reachable && providersRes?.unavailable);
  const bindings = describeBindings(sessionConfig);
  const customTiers = describeCustomTiers(sessionConfig);
  const customRoutes = [
    ...Object.entries(bindings).filter(([, binding]) => binding.custom).map(([tier, binding]) => ({ tier, provider: binding.provider })),
    ...customTiers.map((entry) => ({ tier: entry.id, provider: entry.provider }))
  ];
  const unknown2 = available === null ? [] : customRoutes.filter((route) => !available.some((p) => p.id === route.provider));
  const unknownProviders = [...new Set(unknown2.map((route) => JSON.stringify(route.provider)))];
  const unknownTiers = unknown2.map((route) => route.tier);
  let maxPermission = null;
  let maxPermissionError = null;
  try {
    maxPermission = readMaxPermission() ?? null;
  } catch (err) {
    maxPermissionError = err?.message ?? String(err);
  }
  return {
    content: [{
      type: "text",
      text: JSON.stringify({
        ...sessionConfig,
        custom_tiers: customTiers,
        ...customTiers.length > 0 ? { custom_tiers_note: "Default dispatches use flash/pro; custom_tiers require explicit_opt_in naming the tier id." } : {},
        hub_reachable: reachable,
        hub_url: activeHubUrl,
        active_hub_kind: resolved?.kind ?? null,
        ...hubDiagnostics.length > 0 ? { hub_diagnostics: hubDiagnostics } : {},
        bindings,
        allowed_bindings: configuredBindings(globalConfig2),
        ...include_providers === true ? { available_providers: available } : {
          available_providers_summary: available === null ? null : {
            count: available.length,
            ids: available.slice(0, 16).map((p) => p.id),
            ...available.length > 16 ? { truncated: true } : {},
            hint: "Pass include_providers: true for full model list."
          }
        },
        ...providersUnavailable ? { providers_note: "Hub /providers failed transiently; configured provider ids unverified." } : available === null && customRoutes.length > 0 ? { providers_note: "The hub is not reachable, so configured providers could not be checked; unknown routes fail at dispatch." } : {},
        ...unknown2.length > 0 ? { providers_warning: `Missing DSH provider ${unknownProviders.join(", ")} (bound: ${unknownTiers.join(", ")}).` } : {},
        ...customRoutes.length > 0 ? { route_caveat: "Registered provider != runnable; verify with dsh_worker_probe." } : {},
        worker_profiles: listProfiles().map(({ name, backend, model, effort, cli, permission }) => ({
          name,
          backend,
          model,
          effort,
          cli,
          permission: WORKER_PROFILES[name]?.bypassesPermissions ? "bypass" : permission ?? null
        })),
        max_permission: maxPermission,
        ...maxPermissionError ? { max_permission_warning: maxPermissionError } : {},
        origin: { chain: INHERITED_ORIGIN.chain, depth: INHERITED_ORIGIN.depth, depth_limit: depthLimitNow() }
      })
    }]
  };
});
server.registerTool("dsh_worker_status", {
  title: "Worker status",
  description: "List jobs and cwd-lock entries (never auto-starts).",
  inputSchema: {}
}, async () => {
  const remoteJobs = await hubRouter.listAndReconcileStatus();
  const local = listJobs().map((j) => jobView(j));
  const localIds = new Set(local.map((j) => j.id));
  const dedupedRemote = remoteJobs.filter((j) => !localIds.has(j?.id));
  const locks2 = getCwdLocks().map((l, i) => ({
    kind: "cwd-lock",
    id: `cwd-lock-${i + 1}`,
    cwd: l.cwd,
    holder: l.holder,
    note: "advisory workspace lock: a running worker holds this cwd, so a new dispatch to it is refused (unless allow_concurrent_cwd is set)"
  }));
  return text([...dedupedRemote, ...local, ...locks2]);
});
server.registerTool("dsh_worker_result", {
  title: "Worker result",
  description: "Read result now (no poll; use watch_cmd). Reuses Hub report.",
  inputSchema: {
    job_id: external_exports.string(),
    inline_limit: inlineLimitSchema,
    inline_max_chars: inlineMaxCharsSchema,
    full_reply: fullReplySchema
  }
}, async ({ job_id, inline_limit, inline_max_chars, full_reply }) => {
  syncSessionConfig();
  if (job_id.startsWith("hub-")) {
    if (!isValidHubJobId(job_id)) {
      return codedRefusal(`invalid hub job_id ${JSON.stringify(job_id)}`, "INVALID_JOB_ID");
    }
    const res = await hubRouter.getHubJobResult(job_id);
    if (res.errorPayload) return text(res.errorPayload);
    const { view: view2 } = res;
    if (view2.status === "running") return text(view2);
    if (!Object.hasOwn(view2, "result")) return text(view2);
    return text(finalizeWorkerResult(view2, { inline_limit, inline_max_chars, full_reply, sessionConfig }));
  }
  const job = getJob(job_id);
  if (!job) return errorText({ error: `no such job: ${job_id}` });
  const view = jobView(job, { withResult: true });
  if (view.status === "running") return text(view);
  return text(finalizeWorkerResult(view, { inline_limit, inline_max_chars, full_reply, sessionConfig }));
});
server.registerTool("dsh_worker_cancel", {
  title: "Cancel worker",
  description: "Cancel running job and release cwd lock.",
  inputSchema: { job_id: external_exports.string() }
}, async ({ job_id }) => {
  if (job_id.startsWith("hub-")) {
    if (!isValidHubJobId(job_id)) {
      return codedRefusal(`invalid hub job_id ${JSON.stringify(job_id)}`, "INVALID_JOB_ID");
    }
    const res = await hubRouter.cancelHubJob(job_id);
    if (res.errorPayload) return text(res.errorPayload);
    return text(res.view);
  }
  if (!getJob(job_id)) return errorText({ error: `no such job: ${job_id}` });
  return text(jobView(await cancelJob(job_id), { withResult: true }));
});
server.registerTool("dsh_session_close", {
  title: "Close session",
  description: "Close/tombstone persistent session (needs persistent_sessions).",
  inputSchema: {
    session_id: external_exports.string()
  }
}, async ({ session_id }) => {
  syncSessionConfig();
  if (!sessionConfig.persistent_sessions) return codedRefusal(PERSISTENT_SESSIONS_DISABLED, "PERSISTENT_SESSIONS_DISABLED");
  const sessionId = sessionIdArgOf(session_id);
  if (sessionId === null) return codedRefusal("session_id is required", "INVALID_PERSISTENT_ARGS");
  const res = await hubRouter.closePinnedSession(sessionId, PERSISTENT_STANDALONE_UNSUPPORTED);
  if (res.refusal) return errorText(res.refusal);
  return res.payload?.closed === false && res.payload?.error ? errorText(res.payload) : text(res.payload);
});
await server.connect(new StdioServerTransport());
