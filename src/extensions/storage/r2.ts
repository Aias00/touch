import type {
  StorageConfigs,
  StorageDownloadUploadOptions,
  StorageDownloadResult,
  StorageObjectMetadata,
  StoragePresignedUploadOptions,
  StoragePresignedUploadResult,
  StorageProvider,
  StorageUploadOptions,
  StorageUploadResult,
} from '.';

/**
 * R2 storage provider configs
 * @docs https://developers.cloudflare.com/r2/
 */
export interface R2Configs extends StorageConfigs {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  uploadPath?: string;
  region?: string;
  endpoint?: string;
  publicDomain?: string;
}

/**
 * R2 storage provider implementation
 * @website https://www.cloudflare.com/products/r2/
 */
export class R2Provider implements StorageProvider {
  readonly name = 'r2';
  configs: R2Configs;

  constructor(configs: R2Configs) {
    this.configs = configs;
  }

  private getUploadPath() {
    let uploadPath = this.configs.uploadPath || 'uploads';
    if (uploadPath.startsWith('/')) {
      uploadPath = uploadPath.slice(1);
    }
    if (uploadPath.endsWith('/')) {
      uploadPath = uploadPath.slice(0, -1);
    }
    return uploadPath;
  }

  private getEndpoint() {
    return (
      this.configs.endpoint ||
      `https://${this.configs.accountId}.r2.cloudflarestorage.com`
    );
  }

  getPublicUrl = (options: { key: string; bucket?: string }) => {
    const uploadBucket = options.bucket || this.configs.bucket;
    const uploadPath = this.getUploadPath();
    const url = `${this.getEndpoint()}/${uploadBucket}/${uploadPath}/${options.key}`;
    return this.configs.publicDomain
      ? `${this.configs.publicDomain}/${uploadPath}/${options.key}`
      : url;
  };

  exists = async (options: { key: string; bucket?: string }) => {
    try {
      const metadata = await this.headObject(options);
      return metadata.exists;
    } catch {
      return false;
    }
  };

  async headObject(options: {
    key: string;
    bucket?: string;
  }): Promise<StorageObjectMetadata> {
    const uploadBucket = options.bucket || this.configs.bucket;
    if (!uploadBucket) {
      throw new Error('Bucket is required');
    }

    const uploadPath = this.getUploadPath();
    const url = `${this.getEndpoint()}/${uploadBucket}/${uploadPath}/${options.key}`;

    const { AwsClient } = await import('aws4fetch');
    const client = new AwsClient({
      accessKeyId: this.configs.accessKeyId,
      secretAccessKey: this.configs.secretAccessKey,
      region: this.configs.region || 'auto',
    });

    const response = await client.fetch(
      new Request(url, {
        method: 'HEAD',
      })
    );

    return {
      exists: response.ok,
      key: options.key,
      bucket: uploadBucket,
      contentType: response.headers.get('content-type') || undefined,
      contentLength: response.headers.get('content-length')
        ? Number(response.headers.get('content-length'))
        : undefined,
      provider: this.name,
    };
  }

  async downloadObject(options: {
    key: string;
    bucket?: string;
  }): Promise<StorageDownloadResult> {
    const uploadBucket = options.bucket || this.configs.bucket;
    if (!uploadBucket) {
      throw new Error('Bucket is required');
    }

    const uploadPath = this.getUploadPath();
    const url = `${this.getEndpoint()}/${uploadBucket}/${uploadPath}/${options.key}`;

    const { AwsClient } = await import('aws4fetch');
    const client = new AwsClient({
      accessKeyId: this.configs.accessKeyId,
      secretAccessKey: this.configs.secretAccessKey,
      region: this.configs.region || 'auto',
    });

    const response = await client.fetch(
      new Request(url, {
        method: 'GET',
      })
    );

    if (!response.ok) {
      throw new Error(`Download failed: ${response.statusText}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    return {
      body: new Uint8Array(arrayBuffer),
      contentType: response.headers.get('content-type') || undefined,
      contentLength: response.headers.get('content-length')
        ? Number(response.headers.get('content-length'))
        : undefined,
      provider: this.name,
    };
  }

  async uploadFile(
    options: StorageUploadOptions
  ): Promise<StorageUploadResult> {
    try {
      const uploadBucket = options.bucket || this.configs.bucket;
      if (!uploadBucket) {
        return {
          success: false,
          error: 'Bucket is required',
          provider: this.name,
        };
      }

      const bodyArray =
        options.body instanceof Buffer
          ? new Uint8Array(options.body)
          : options.body;

      const uploadPath = this.getUploadPath();

      // R2 endpoint format: https://<accountId>.r2.cloudflarestorage.com
      // Use custom endpoint if provided, otherwise use default
      const url = `${this.getEndpoint()}/${uploadBucket}/${uploadPath}/${options.key}`;

      const { AwsClient } = await import('aws4fetch');

      // R2 uses "auto" as region for S3 API compatibility
      const client = new AwsClient({
        accessKeyId: this.configs.accessKeyId,
        secretAccessKey: this.configs.secretAccessKey,
        region: this.configs.region || 'auto',
      });

      const headers: Record<string, string> = {
        'Content-Type': options.contentType || 'application/octet-stream',
        'Content-Disposition': options.disposition || 'inline',
        'Content-Length': bodyArray.length.toString(),
      };

      const request = new Request(url, {
        method: 'PUT',
        headers,
        body: bodyArray as any,
      });

      const response = await client.fetch(request);

      if (!response.ok) {
        return {
          success: false,
          error: `Upload failed: ${response.statusText}`,
          provider: this.name,
        };
      }

      const publicUrl =
        this.getPublicUrl({ key: options.key, bucket: uploadBucket }) || url;

      return {
        success: true,
        location: url,
        bucket: uploadBucket,
        uploadPath: uploadPath,
        key: options.key,
        filename: options.key.split('/').pop(),
        url: publicUrl,
        provider: this.name,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        provider: this.name,
      };
    }
  }

  async createPresignedUpload(
    options: StoragePresignedUploadOptions
  ): Promise<StoragePresignedUploadResult> {
    const uploadBucket = options.bucket || this.configs.bucket;
    if (!uploadBucket) {
      throw new Error('Bucket is required');
    }

    const uploadPath = this.getUploadPath();
    const expiresIn = options.expiresIn || 300;
    const unsignedUrl = new URL(
      `${this.getEndpoint()}/${uploadBucket}/${uploadPath}/${options.key}`
    );
    unsignedUrl.searchParams.set('X-Amz-Expires', String(expiresIn));

    const { AwsClient } = await import('aws4fetch');
    const client = new AwsClient({
      accessKeyId: this.configs.accessKeyId,
      secretAccessKey: this.configs.secretAccessKey,
      region: this.configs.region || 'auto',
      service: 's3',
    });

    const signedRequest = await client.sign(unsignedUrl.toString(), {
      method: 'PUT',
      headers: {
        'Content-Type': options.contentType,
        'Content-Disposition': options.disposition || 'inline',
      },
      aws: {
        signQuery: true,
        allHeaders: true,
      },
    });

    return {
      key: options.key,
      uploadUrl: signedRequest.url.toString(),
      method: 'PUT',
      headers: {
        'Content-Type': options.contentType,
        'Content-Disposition': options.disposition || 'inline',
      },
      url: this.getPublicUrl({ key: options.key, bucket: uploadBucket }),
      expiresIn,
      provider: this.name,
    };
  }

  async deleteObject(options: { key: string; bucket?: string }): Promise<void> {
    const uploadBucket = options.bucket || this.configs.bucket;
    if (!uploadBucket) {
      throw new Error('Bucket is required');
    }

    const uploadPath = this.getUploadPath();
    const url = `${this.getEndpoint()}/${uploadBucket}/${uploadPath}/${options.key}`;

    const { AwsClient } = await import('aws4fetch');
    const client = new AwsClient({
      accessKeyId: this.configs.accessKeyId,
      secretAccessKey: this.configs.secretAccessKey,
      region: this.configs.region || 'auto',
    });

    const response = await client.fetch(
      new Request(url, {
        method: 'DELETE',
      })
    );

    if (!response.ok && response.status !== 404) {
      throw new Error(`Delete failed: ${response.statusText}`);
    }
  }

  async downloadAndUpload(
    options: StorageDownloadUploadOptions
  ): Promise<StorageUploadResult> {
    try {
      const response = await fetch(options.url);
      if (!response.ok) {
        return {
          success: false,
          error: `HTTP error! status: ${response.status}`,
          provider: this.name,
        };
      }

      if (!response.body) {
        return {
          success: false,
          error: 'No body in response',
          provider: this.name,
        };
      }

      const arrayBuffer = await response.arrayBuffer();
      const body = new Uint8Array(arrayBuffer);

      return this.uploadFile({
        body,
        key: options.key,
        bucket: options.bucket,
        contentType: options.contentType,
        disposition: options.disposition,
      });
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        provider: this.name,
      };
    }
  }
}

/**
 * Create R2 provider with configs
 */
export function createR2Provider(configs: R2Configs): R2Provider {
  return new R2Provider(configs);
}
