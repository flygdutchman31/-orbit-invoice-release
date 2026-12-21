import { StrKey } from '../node_modules/@stellar/stellar-sdk/lib/esm/base/strkey.js';

export const validAddress = (value) => StrKey.isValidEd25519PublicKey(value);
