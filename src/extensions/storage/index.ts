/**
 * Storage upload options interface
 */
export interface StorageUploadOptions {
  body: Buffer | Uint8Array;
  key: string;
  contentType?: string;
  bucket?: string;
  onProgress?: (progress: number) => void;
  disposition?: 'inline' | 'attachment';
}

/**
 * Storage download and upload options interface
 */
export interface StorageDownloadUploadOptions {
  url: string;
  key: string;
  bucket?: string;
  contentType?: string;
  disposition?: 'inline' | 'attachment';
}

export interface StoragePresignedUploadOptions {
  key: string;
  contentType: string;
  bucket?: string;
  disposition?: 'inline' | 'attachment';
  expiresIn?: number;
}

export interface StoragePresignedUploadResult {
  key: string;
  uploadUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
  url?: string;
  expiresIn: number;
  provider: string;
}

export interface StorageObjectMetadata {
  exists: boolean;
  key: string;
  bucket?: string;
  contentType?: string;
  contentLength?: number;
  provider: string;
}

export interface StorageDownloadResult {
  body: Uint8Array;
  contentType?: string;
  contentLength?: number;
  provider: string;
}

/**
 * Storage upload result interface
 */
export interface StorageUploadResult {
  success: boolean;
  location?: string;
  bucket?: string;
  uploadPath?: string;
  key?: string;
  filename?: string;
  url?: string;
  error?: string;
  provider: string;
}

/**
 * Storage configs interface
 */
export interface StorageConfigs {
  [key: string]: any;
}

/**
 * Storage provider interface
 */
export interface StorageProvider {
  // provider name
  readonly name: string;

  // provider configs
  configs: StorageConfigs;

  // check if object exists (optional)
  exists?: (options: { key: string; bucket?: string }) => Promise<boolean>;

  // inspect object metadata (optional)
  headObject?: (
    options: { key: string; bucket?: string }
  ) => Promise<StorageObjectMetadata>;

  // download file body (optional)
  downloadObject?: (
    options: { key: string; bucket?: string }
  ) => Promise<StorageDownloadResult>;

  // get public url for key (optional)
  getPublicUrl?: (options: { key: string; bucket?: string }) => string;

  // upload file
  uploadFile(options: StorageUploadOptions): Promise<StorageUploadResult>;

  // create direct-upload params for browser PUT
  createPresignedUpload?(
    options: StoragePresignedUploadOptions
  ): Promise<StoragePresignedUploadResult>;

  deleteObject?: (options: { key: string; bucket?: string }) => Promise<void>;

  // download and upload
  downloadAndUpload(
    options: StorageDownloadUploadOptions
  ): Promise<StorageUploadResult>;
}

/**
 * Storage manager to manage all storage providers
 */
export class StorageManager {
  // storage providers
  private providers: StorageProvider[] = [];
  private defaultProvider?: StorageProvider;

  private ensureDefaultProvider() {
    // set default provider if not set
    if (!this.defaultProvider && this.providers.length > 0) {
      this.defaultProvider = this.providers[0];
    }

    if (!this.defaultProvider) {
      throw new Error('No storage provider configured');
    }

    return this.defaultProvider;
  }

  // add storage provider
  addProvider(provider: StorageProvider, isDefault = false) {
    this.providers.push(provider);
    if (isDefault) {
      this.defaultProvider = provider;
    }
  }

  // get provider by name
  getProvider(name: string): StorageProvider | undefined {
    return this.providers.find((p) => p.name === name);
  }

  // upload file using default provider
  async uploadFile(
    options: StorageUploadOptions
  ): Promise<StorageUploadResult> {
    return this.ensureDefaultProvider().uploadFile(options);
  }

  async createPresignedUpload(
    options: StoragePresignedUploadOptions
  ): Promise<StoragePresignedUploadResult> {
    const provider = this.ensureDefaultProvider();
    if (!provider.createPresignedUpload) {
      throw new Error('Selected storage provider does not support direct uploads');
    }

    return provider.createPresignedUpload(options);
  }

  // upload file using specific provider
  async uploadFileWithProvider(
    options: StorageUploadOptions,
    providerName: string
  ): Promise<StorageUploadResult> {
    const provider = this.getProvider(providerName);
    if (!provider) {
      throw new Error(`Storage provider '${providerName}' not found`);
    }
    return provider.uploadFile(options);
  }

  // download and upload using default provider
  async downloadAndUpload(
    options: StorageDownloadUploadOptions
  ): Promise<StorageUploadResult> {
    return this.ensureDefaultProvider().downloadAndUpload(options);
  }

  // check if object exists using default provider (if supported)
  async exists(options: { key: string; bucket?: string }): Promise<boolean> {
    const provider = this.ensureDefaultProvider();
    if (!provider.exists) return false;
    return provider.exists(options);
  }

  async headObject(
    options: { key: string; bucket?: string }
  ): Promise<StorageObjectMetadata> {
    const provider = this.ensureDefaultProvider();
    if (!provider.headObject) {
      throw new Error('Selected storage provider does not support headObject');
    }

    return provider.headObject(options);
  }

  async downloadObject(
    options: { key: string; bucket?: string }
  ): Promise<StorageDownloadResult> {
    const provider = this.ensureDefaultProvider();
    if (!provider.downloadObject) {
      throw new Error('Selected storage provider does not support downloadObject');
    }

    return provider.downloadObject(options);
  }

  // get public url using default provider (if supported)
  getPublicUrl(options: { key: string; bucket?: string }): string | undefined {
    const provider = this.ensureDefaultProvider();
    if (!provider.getPublicUrl) return undefined;
    return provider.getPublicUrl(options);
  }

  // download and upload using specific provider
  async downloadAndUploadWithProvider(
    options: StorageDownloadUploadOptions,
    providerName: string
  ): Promise<StorageUploadResult> {
    const provider = this.getProvider(providerName);
    if (!provider) {
      throw new Error(`Storage provider '${providerName}' not found`);
    }
    return provider.downloadAndUpload(options);
  }

  async deleteObject(options: { key: string; bucket?: string }): Promise<void> {
    const provider = this.ensureDefaultProvider();
    if (!provider.deleteObject) {
      throw new Error('Selected storage provider does not support deleteObject');
    }

    return provider.deleteObject(options);
  }

  // get all provider names
  getProviderNames(): string[] {
    return this.providers.map((p) => p.name);
  }
}

// Global storage manager instance
export const storageManager = new StorageManager();

// Export all providers
export * from './s3';
export * from './r2';
