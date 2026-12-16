import { handleApi } from '../../js/inquiry-core.mjs';

export async function onRequest(context) {
  return handleApi(context.request, {
    env: context.env || {},
    assets: context.env?.ASSETS
  });
}
