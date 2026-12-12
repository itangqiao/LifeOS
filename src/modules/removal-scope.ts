import type {UninstallPlan} from '../supervisor/filesystem.ts';

type Scope=Pick<UninstallPlan,'affected'|'businessData'>;
type Result={removed:string[];retained:string[];purged:string[]};

const owners=(ids:string[])=>ids.map(id=>id==='family.graph'?'家谱档案（family.graph）':id).join('、');
const outside=(ids:string[])=>ids.includes('webdeck.bookmarks')
 ? '网页收藏的账号和收藏保存在独立数据库中，本次卸载不会清除它们。'
 : '此操作不清理独立数据库。';

export function removalScope(plan:Scope,decision:'keep'|'purge'|null){
 const files=owners(plan.businessData);
 return {
  program:'卸载时移除：'+plan.affected.join('、')+' 的程序、安装目录内的运行配置与缓存（如有）。',
  files:files
   ? (decision===null?'可选择保留或清除的专属业务文件：':decision==='keep'?'将保留专属业务文件：':'将永久清除专属业务文件：')+files+'。'
   : '本次没有可清除的专属业务文件，两种选择的移除范围相同。',
  outside:outside(plan.affected),
 };
}

export function removalNotice(result:Result){
 const kept=owners(result.retained),deleted=owners(result.purged);
 return [
  '已卸载：'+result.removed.join('、')+'。',
  kept&&'已保留专属业务文件：'+kept+'。',
  deleted&&'已清除专属业务文件：'+deleted+'。',
  !kept&&!deleted&&'本次未涉及专属业务文件。',
  outside(result.removed),
 ].filter(Boolean).join('');
}
