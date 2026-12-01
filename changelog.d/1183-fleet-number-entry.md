### Fixed

- Fleet number fields keep an incomplete or malformed entry (`12.`, `-`, `1,2,3`, out of range), flag it with an accessible message and block save or the next wizard step instead of storing 0 or a hidden old value.
