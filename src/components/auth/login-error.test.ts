import assert from "node:assert/strict";
import test from "node:test";
import {
  getLoginExceptionErrorMessage,
  getLoginResponseErrorMessage,
  isLoginNetworkError,
} from "./login-error.ts";

test("login response errors distinguish invalid credentials from service failures", () => {
  assert.equal(
    getLoginResponseErrorMessage({
      status: 401,
      message: "Invalid email or password",
    }),
    "تعذّر تسجيل الدخول. تحقق من بيانات الحساب.",
  );
  assert.equal(
    getLoginResponseErrorMessage({
      status: 403,
      message: "Forbidden",
    }),
    "تعذّر تسجيل الدخول إلى هذا الحساب. تواصل مع مسؤول النظام.",
  );
  assert.equal(
    getLoginResponseErrorMessage({
      status: 503,
      message: "Service Unavailable",
    }),
    "توجد مشكلة مؤقتة في خدمة تسجيل الدخول. حاول مرة أخرى لاحقًا.",
  );
});

test("only recognizable fetch network errors are reported as connection failures", () => {
  assert.equal(isLoginNetworkError(new TypeError("Failed to fetch")), true);
  assert.equal(isLoginNetworkError(new TypeError("Invalid response shape")), false);
  assert.equal(isLoginNetworkError(new Error("network down")), false);
  assert.equal(
    getLoginExceptionErrorMessage(new TypeError("Failed to fetch")),
    "تعذّر الاتصال بخدمة تسجيل الدخول. حاول مرة أخرى.",
  );
  assert.equal(
    getLoginExceptionErrorMessage(new TypeError("fetch failed")),
    "تعذّر الاتصال بخدمة تسجيل الدخول. حاول مرة أخرى.",
  );
  assert.equal(
    getLoginExceptionErrorMessage(new TypeError("Invalid response shape")),
    "تعذّر إكمال تسجيل الدخول. حاول مرة أخرى.",
  );
  assert.equal(
    getLoginExceptionErrorMessage(new Error("server exception")),
    "تعذّر إكمال تسجيل الدخول. حاول مرة أخرى.",
  );
});
