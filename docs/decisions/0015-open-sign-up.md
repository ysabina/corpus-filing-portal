# 0015 Open sign-up

Context: The invite code blocked the owner from creating an account and added friction with no clear benefit.

Choice: Anyone can register with an email and a password of 10 or more characters. The `SIGNUP_CODE` setting is removed. The API still accepts and ignores a `code` field, so older clients keep working.

Reason: The paid parts are already protected. Model calls need a signed-in user and stop at per-user and global daily caps (fail closed), and failed sign-ins are rate limited.

Alternatives: Keep the invite code, which was rejected at the owner's request. Email verification, which is deferred because it needs an email provider dependency.
