import { PROBLEM_CODE, problemCodeForStatus, type TProblemCode } from '@finly/validation';

export type TKnownProblem = {
  status: number;
  code: TProblemCode;
};

export type TProblemFieldError = {
  path: string;
  code: string;
  message: string;
};

export type TValidationIssue = {
  instancePath: string;
  keyword: string;
  message?: string;
};

type TFrameworkError = {
  code?: unknown;
  statusCode?: unknown;
};

const HTTP_STATUS = {
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  PAYLOAD_TOO_LARGE: 413,
  URI_TOO_LONG: 414,
  UNSUPPORTED_MEDIA_TYPE: 415,
  SERVER_ERROR: 500,
} as const;

const FALLBACK_FIELD_MESSAGE = 'invalid';
const CUSTOM_CODE_PATTERN = /^[a-z][a-z0-9]*(_[a-z0-9]+)+$/;
const LEADING_SLASH = /^\//;
const PATH_SEPARATOR = /\//g;
const FIELD_PATH_SEPARATOR = '.';

const BAD_REQUEST: TKnownProblem = { status: HTTP_STATUS.BAD_REQUEST, code: PROBLEM_CODE.BAD_REQUEST };
const VALIDATION_FAILED: TKnownProblem = { status: HTTP_STATUS.BAD_REQUEST, code: PROBLEM_CODE.VALIDATION_FAILED };
const PAYLOAD_TOO_LARGE: TKnownProblem = { status: HTTP_STATUS.PAYLOAD_TOO_LARGE, code: PROBLEM_CODE.PAYLOAD_TOO_LARGE };
const LIMIT_EXCEEDED: TKnownProblem = { status: HTTP_STATUS.PAYLOAD_TOO_LARGE, code: PROBLEM_CODE.LIMIT_EXCEEDED };

const FRAMEWORK_PROBLEMS: Readonly<Record<string, TKnownProblem>> = {
  FST_ERR_CTP_BODY_TOO_LARGE: PAYLOAD_TOO_LARGE,
  FST_REQ_FILE_TOO_LARGE: { status: HTTP_STATUS.PAYLOAD_TOO_LARGE, code: PROBLEM_CODE.FILE_TOO_LARGE },
  FST_PARTS_LIMIT: LIMIT_EXCEEDED,
  FST_FILES_LIMIT: LIMIT_EXCEEDED,
  FST_FIELDS_LIMIT: LIMIT_EXCEEDED,
  FST_ERR_CTP_INVALID_MEDIA_TYPE: { status: HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE, code: PROBLEM_CODE.UNSUPPORTED_MEDIA_TYPE },
  FST_INVALID_MULTIPART_CONTENT_TYPE: { status: HTTP_STATUS.BAD_REQUEST, code: PROBLEM_CODE.MULTIPART_REQUIRED },
  FST_INVALID_JSON_FIELD_ERROR: VALIDATION_FAILED,
  FST_ERR_VALIDATION: VALIDATION_FAILED,
  FST_ERR_CTP_INVALID_JSON_BODY: BAD_REQUEST,
  FST_ERR_CTP_EMPTY_JSON_BODY: BAD_REQUEST,
  FST_ERR_CTP_INVALID_CONTENT_LENGTH: BAD_REQUEST,
  FST_ERR_INVALID_URL: BAD_REQUEST,
  FST_PROTO_VIOLATION: BAD_REQUEST,
  FST_MP_PREMATURE_CLOSE: BAD_REQUEST,
  FST_ERR_MAX_PARAM_LENGTH: { status: HTTP_STATUS.URI_TOO_LONG, code: PROBLEM_CODE.BAD_REQUEST },
  FST_ERR_NOT_FOUND: { status: HTTP_STATUS.NOT_FOUND, code: PROBLEM_CODE.ROUTE_NOT_FOUND },
};

const isClientError = (status: number): boolean => status >= HTTP_STATUS.BAD_REQUEST && status < HTTP_STATUS.SERVER_ERROR;

export const frameworkProblem = (error: TFrameworkError): TKnownProblem | undefined => {
  const known = typeof error.code === 'string' ? FRAMEWORK_PROBLEMS[error.code] : undefined;
  if (known) return known;
  const status = typeof error.statusCode === 'number' ? error.statusCode : undefined;
  return status !== undefined && isClientError(status) ? { status, code: problemCodeForStatus(status) } : undefined;
};

export const fieldError = (issue: TValidationIssue): TProblemFieldError => {
  const message = issue.message ?? FALLBACK_FIELD_MESSAGE;
  return {
    path: issue.instancePath.replace(LEADING_SLASH, '').replace(PATH_SEPARATOR, FIELD_PATH_SEPARATOR),
    code: CUSTOM_CODE_PATTERN.test(message) ? message : issue.keyword,
    message,
  };
};
