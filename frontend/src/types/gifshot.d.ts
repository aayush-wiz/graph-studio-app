declare module 'gifshot' {
  export type CreateGIFOptions = {
    images: string[]
    gifWidth?: number
    gifHeight?: number
    frameDuration?: number
    numWorkers?: number
    sampleInterval?: number
    progressCallback?: (captureProgress: number) => void
  }

  export type CreateGIFSuccess = {
    error: false
    image: string
  }

  export type CreateGIFFailure = {
    error: true
    errorMsg?: string
  }

  export type CreateGIFResponse = CreateGIFSuccess | CreateGIFFailure

  const gifshot: {
    createGIF(options: CreateGIFOptions, callback: (result: CreateGIFResponse) => void): void
  }

  export default gifshot
}


