export interface EncryptedPayload {
  readonly keyVersion: number;
  readonly iv: string;
  readonly authTag: string;
  readonly ciphertext: string;
}

export interface ISecretCipher {
  encrypt(plaintext: string, aad?: string): EncryptedPayload;
  decrypt(payload: EncryptedPayload, aad?: string): string;
}
