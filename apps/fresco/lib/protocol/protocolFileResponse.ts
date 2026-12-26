/** Answers a request for the file of a draft or of a version. */
export const protocolFileResponse = (file: Blob) =>
  // Streamed, because a serverless host limits the size of a response that is
  // not.
  new Response(file.stream(), {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': 'attachment',
      'Cache-Control': 'no-store',
    },
  });
