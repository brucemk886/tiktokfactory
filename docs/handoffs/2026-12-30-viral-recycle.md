# 爆款赛道管理与回收站

## 目标与决策
支持管理员在桌面端和统一工厂 API 手动创建空赛道、删除和恢复赛道或赛道内账号。factory_kv 保存手动赛道和删除标记，保留历史采样。看板、每日任务和机会池过滤已删除数据，导入返回 skippedDeleted。先恢复父赛道，再恢复单独删除的账号。独立对标配置不变。

## 接口
统一接口使用 psychology 模块下的 benchmarks.viral.create、benchmarks.viral.delete、benchmarks.viral.trash、benchmarks.viral.restore。写入传独立 requestId 和 params.body。赛道用 type=track 和 track，账号用 type=account、track 和 handle。查询回收站无需 body。

## 文件
factory-cloud/src 下的 viral-categories、viral-tracks、viral-videos、viral-daily、psychology-benchmarks、factory-api-catalog 和 ui-asset-manifest，public/viral-tracks 页面以及对应接口与桌面测试。

## 测试
运行 assets:manifest、psychology-benchmarks、factory-api、psychology-member-permissions、ui-assets 和 scripts/viral-tracks-ui 共 60 项通过。覆盖仅视频赛道、跨赛道改写拦截、独立删除、恢复与权限。

## 待办与下一步
未在生产库操作真实数据。部署后核验静态资源，按需检查下一次 Gemini 导入的跳过数量。
