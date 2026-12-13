import {pluginHttp} from '@/src/server/http/plugin-dispatch';
export const runtime='nodejs';
export const {GET,DELETE,POST}=pluginHttp.task;
