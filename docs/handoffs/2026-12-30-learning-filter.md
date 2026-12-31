# Learning 画风过滤

## 目标和决策
仅 Learning 排除 3D 与混合账号及视频。生产库按已有画风核对后，写入可恢复账号标记 10 条，关联视频 6 条。保留原删除标记。复核剩余 6 个已标明 2D 的账号及 7 条视频。

## 文件与接口
factory-cloud/src 下 viral-categories、viral-daily、viral-tracks、viral-videos、factory-api-catalog、ui-asset-manifest，public/viral-tracks.js 及接口和桌面测试。任务列表和领取下发 learningRule。新账号与独立视频提供 style，指标更新可复用画风。跳过数见 skipped3D 和 skippedUnclassified。

## 验证和后续
61 项测试通过，覆盖画风、混合批次、非 Learning 和按日更新。未修改外部 Gemini 定时任务本体。下一次采集核对执行端是否读取 learningRule。过滤依据调研字段，无视频逐帧分类。
