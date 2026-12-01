const INVALID_CREDENTIALS_MESSAGE =
  "تعذّر تسجيل الدخول. تحقق من بيانات الحساب.";
const ACCOUNT_UNAVAILABLE_MESSAGE =
  "تعذّر تسجيل الدخول إلى هذا الحساب. تواصل مع مسؤول النظام.";
const AUTH_SERVICE_ERROR_MESSAGE =
  "توجد مشكلة مؤقتة في خدمة تسجيل الدخول. حاول مرة أخرى لاحقًا.";
const GENERIC_LOGIN_ERROR_MESSAGE =
  "تعذّر إكمال تسجيل الدخول. حاول مرة أخرى.";
const CONNECTION_ERROR_MESSAGE =
  "تعذّر الاتصال بخدمة تسجيل الدخول. حاول مرة أخرى.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function getLoginResponseErrorMessage(error: unknown) {
  if (!isRecord(error)) return GENERIC_LOGIN_ERROR_MESSAGE;

  const nestedError = isRecord(error.error) ? error.error : undefined;
  const code =
    typeof error.code === "string"
      ? error.code
      : typeof nestedError?.code === "string"
        ? nestedError.code
        : undefined;
  const status =
    typeof error.status === "number"
      ? error.status
      : typeof error.statusCode === "number"
        ? error.statusCode
        : undefined;

  if (code === "INVALID_EMAIL_OR_PASSWORD" || status === 401) {
    return INVALID_CREDENTIALS_MESSAGE;
  }
  if (status === 403) return ACCOUNT_UNAVAILABLE_MESSAGE;
  if (status !== undefined && status >= 500) {
    return AUTH_SERVICE_ERROR_MESSAGE;
  }
  return GENERIC_LOGIN_ERROR_MESSAGE;
}

export function isLoginNetworkError(error: unknown) {
  if (
    error instanceof TypeError &&
    /failed to fetch|fetch failed|load failed|networkerror|err_connection_refused/i.test(
      error.message,
    )
  ) {
    return true;
  }
  return false;
}

export function getLoginExceptionErrorMessage(error: unknown) {
  return isLoginNetworkError(error)
    ? CONNECTION_ERROR_MESSAGE
    : GENERIC_LOGIN_ERROR_MESSAGE;
}
