// ── 表→实例映射表 ────────────────────────────────────────────
// 按 tableName 的 base name（去掉 _N 分片后缀）查找 instanceId + dbName

export interface TableEntry {
  tableName: string;   // 基表名（无分片后缀）
  instanceId: number;
  dbName: string;
  comment: string;
  sharded?: boolean;   // true = 分片表，查询时需确定分片
}

// 查找结果：返回所有匹配项，由调用方按需选择
export interface LookupResult {
  exact: TableEntry | null;       // 精确匹配
  fuzzy: TableEntry[];            // 模糊匹配（表名包含关键词）
  allMatches: TableEntry[];       // 所有匹配
}

const TABLE_MAP: TableEntry[] = [
  // ── 实例 150: marketing-base ──
  { tableName: "t_activity_algorithm", instanceId: 150, dbName: "frxs_marketing_activity", comment: "活动算法信息表" },
  { tableName: "t_activity_award", instanceId: 150, dbName: "frxs_marketing_activity", comment: "礼包id" },
  { tableName: "t_activity_award_pool", instanceId: 150, dbName: "frxs_marketing_activity", comment: "奖池" },
  { tableName: "t_activity_base_info", instanceId: 150, dbName: "frxs_marketing_activity", comment: "活动基本信息表" },
  { tableName: "t_activity_claim_info", instanceId: 150, dbName: "frxs_marketing_activity", comment: "活动推荐关系配置表" },
  { tableName: "t_activity_ladderreward", instanceId: 150, dbName: "frxs_marketing_activity", comment: "阶梯规则" },
  { tableName: "t_activity_quota_rule", instanceId: 150, dbName: "frxs_marketing_activity", comment: "营销活动指标规则" },
  { tableName: "t_activity_referrer_info", instanceId: 150, dbName: "frxs_marketing_activity", comment: "活动推荐关系配置表" },
  { tableName: "t_activity_resource", instanceId: 150, dbName: "frxs_marketing_activity", comment: "活动资源" },
  { tableName: "t_async_retry", instanceId: 150, dbName: "frxs_marketing_activity", comment: "异步重试任务表" },
  { tableName: "t_marketing_activity", instanceId: 150, dbName: "frxs_marketing_activity", comment: "营销活动" },
  { tableName: "t_mkt_excel_batch_record", instanceId: 150, dbName: "frxs_marketing_excel", comment: "批量创建活动记录表" },
  { tableName: "t_activity_business_type", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动类型维护表" },
  { tableName: "t_activity_definition_node", instanceId: 150, dbName: "frxs_marketing_node", comment: "节点定义表" },
  { tableName: "t_activity_definition_node_attr_process", instanceId: 150, dbName: "frxs_marketing_node", comment: "节点定义-属性-执行参数" },
  { tableName: "t_activity_definition_node_attr_save", instanceId: 150, dbName: "frxs_marketing_node", comment: "节点定义-属性-运营配置" },
  { tableName: "t_activity_definition_node_rule", instanceId: 150, dbName: "frxs_marketing_node", comment: "节点定义-规则" },
  { tableName: "t_activity_dictionary", instanceId: 150, dbName: "frxs_marketing_node", comment: "字典表" },
  { tableName: "t_activity_instance", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动实例" },
  { tableName: "t_activity_instance_node", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动实例-节点" },
  { tableName: "t_activity_instance_node_attr", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动实例-节点-属性" },
  { tableName: "t_activity_instance_node_rule", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动实例-节点-规则" },
  { tableName: "t_activity_node_retry", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动节点执行引擎事件重试表" },
  { tableName: "t_activity_operation_log", instanceId: 150, dbName: "frxs_marketing_node", comment: "营销活动操作日志表" },
  { tableName: "t_activity_order", instanceId: 150, dbName: "frxs_marketing_node", comment: "支付记录表" },
  { tableName: "t_activity_permanent_component", instanceId: 150, dbName: "frxs_marketing_node", comment: "永久组件" },
  { tableName: "t_activity_special_award_ref", instanceId: 150, dbName: "frxs_marketing_node", comment: "特殊奖品关联表" },
  { tableName: "t_activity_submission", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动提报数据主表" },
  { tableName: "t_activity_submission_ext", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动提报扩展表" },
  { tableName: "t_activity_task_quota", instanceId: 150, dbName: "frxs_marketing_node", comment: "任务指标表" },
  { tableName: "t_activity_template", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动模板表" },
  { tableName: "t_activity_template_node", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动模板-节点" },
  { tableName: "t_activity_template_node_attr", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动模板-节点-属性" },
  { tableName: "t_activity_template_node_rule", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动模板-节点-规则" },
  { tableName: "t_activity_timing_task", instanceId: 150, dbName: "frxs_marketing_node", comment: "修改活动状态任务表" },
  { tableName: "t_activity_web_node_field_mapper", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动模板-前端展示字段映射" },
  { tableName: "t_activity_web_node_sort_mapper", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动模板-前端展示节点排序映射" },
  { tableName: "t_notification_config", instanceId: 150, dbName: "frxs_marketing_node", comment: "通知配置表" },
  { tableName: "t_notification_content", instanceId: 150, dbName: "frxs_marketing_node", comment: "消息投放内容表" },
  { tableName: "t_notification_popup", instanceId: 150, dbName: "frxs_marketing_node", comment: "投放表" },
  { tableName: "t_notification_template", instanceId: 150, dbName: "frxs_marketing_node", comment: "模板表" },
  { tableName: "t_notification_template_field", instanceId: 150, dbName: "frxs_marketing_node", comment: "模板字段表" },
  { tableName: "t_submission_template_rel", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动提报类型和模版的关系表" },
  { tableName: "t_sequence", instanceId: 150, dbName: "frxs_marketing_sync", comment: "" },
  { tableName: "t_user_sync_batch", instanceId: 150, dbName: "frxs_marketing_sync", comment: "用户数据同步批次表" },
  { tableName: "t_user_sync_batch_info", instanceId: 150, dbName: "frxs_marketing_sync", comment: "用户数据同步批次详情表（0-15分片）", sharded: true },
  { tableName: "t_user_sync_batch_region", instanceId: 150, dbName: "frxs_marketing_sync", comment: "用户批次区域信息" },
  { tableName: "t_kronos_time_config", instanceId: 150, dbName: "frxs_ug_libra", comment: "时间配置" },
  { tableName: "t_scenario_app", instanceId: 150, dbName: "frxs_ug_libra", comment: "注册预案平台的应用" },
  { tableName: "t_scenario_info", instanceId: 150, dbName: "frxs_ug_libra", comment: "预案配置表" },
  { tableName: "t_scenario_operation_log", instanceId: 150, dbName: "frxs_ug_libra", comment: "操作记录" },
  { tableName: "t_scenario_resource_apollo", instanceId: 150, dbName: "frxs_ug_libra", comment: "预案apollo配置" },
  { tableName: "t_scenario_resource_sentinel", instanceId: 150, dbName: "frxs_ug_libra", comment: "预案sentinel配置" },
  { tableName: "t_activity_resource", instanceId: 150, dbName: "frxs_marketing_node", comment: "活动默认素材配置表" },
  { tableName: "t_async_retry", instanceId: 150, dbName: "frxs_marketing_sync", comment: "异步重试任务表" },
  { tableName: "t_async_retry", instanceId: 150, dbName: "marketing_venue", comment: "异步重试任务表" },
  { tableName: "t_activity_experiment", instanceId: 150, dbName: "frxs_marketing_node", comment: "实验场次配置表" },
  { tableName: "t_activity_dictionary", instanceId: 150, dbName: "frxs_marketing_activity", comment: "字典表" },

  // ── 实例 162: coupon-0-1 ──
  { tableName: "t_integral_account", instanceId: 162, dbName: "frxs_marketing_integral_0", comment: "积分账户（0-127分片）", sharded: true },
  { tableName: "t_integral_after_sale_detail", instanceId: 162, dbName: "frxs_marketing_integral_0", comment: "售后详情（0-127分片）", sharded: true },
  { tableName: "marketing_shop_activity", instanceId: 162, dbName: "frxs_marketing_shop", comment: "营销到家店铺活动" },
  { tableName: "marketing_shop_coupon", instanceId: 162, dbName: "frxs_marketing_shop", comment: "店铺优惠券" },
  { tableName: "marketing_shop_promotion_single", instanceId: 162, dbName: "frxs_marketing_shop", comment: "促销商品" },
  { tableName: "t_card_record", instanceId: 162, dbName: "frxs_marketing_shop", comment: "领卡记录表" },
  { tableName: "t_user_award_record", instanceId: 162, dbName: "frxs_marketing_shop", comment: "" },
  { tableName: "t_activity_claim_info", instanceId: 162, dbName: "frxs_marketing_tool", comment: "活动发放配置表" },
  { tableName: "t_integral_budget", instanceId: 162, dbName: "frxs_marketing_tool", comment: "积分预算表" },
  { tableName: "t_integral_budget_grant_detail", instanceId: 162, dbName: "frxs_marketing_tool", comment: "积分预算发放和使用汇总" },
  { tableName: "t_integral_budget_grant_record", instanceId: 162, dbName: "frxs_marketing_tool", comment: "积分预算发放流水" },
  { tableName: "t_integral_operation_log", instanceId: 162, dbName: "frxs_marketing_tool", comment: "积分配置操作记录表" },
  { tableName: "t_integral_rule", instanceId: 162, dbName: "frxs_marketing_tool", comment: "积分使用规则配置表" },
  { tableName: "t_integral_rule_crowd_mapping", instanceId: 162, dbName: "frxs_marketing_tool", comment: "人群和规则工具id映射表" },
  { tableName: "t_marketing_fund_journal", instanceId: 162, dbName: "frxs_marketing_tool", comment: "" },
  { tableName: "t_marketing_shield_plan", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销屏蔽计划主表" },
  { tableName: "t_marketing_shield_plan_product", instanceId: 162, dbName: "frxs_marketing_tool", comment: "屏蔽计划商品圈选明细表" },
  { tableName: "t_marketing_shield_plan_store", instanceId: 162, dbName: "frxs_marketing_tool", comment: "屏蔽计划门店标签关联表" },
  { tableName: "t_marketing_ticket_sum_detail", instanceId: 162, dbName: "frxs_marketing_tool", comment: "电子券周期汇总金额流水" },
  { tableName: "t_marketing_tool_activity", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具活动表" },
  { tableName: "t_marketing_tool_activity_bearer", instanceId: 162, dbName: "frxs_marketing_tool", comment: "工具活动成本承担方比例表" },
  { tableName: "t_marketing_tool_activity_capital_increase", instanceId: 162, dbName: "frxs_marketing_tool", comment: "" },
  { tableName: "t_marketing_tool_activity_channel", instanceId: 162, dbName: "frxs_marketing_tool", comment: "工具活动渠道信息表" },
  { tableName: "t_marketing_tool_activity_config", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具配置" },
  { tableName: "t_marketing_tool_activity_config_detail", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具配置详情" },
  { tableName: "t_marketing_tool_activity_config_journal", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具配置操作流水" },
  { tableName: "t_marketing_tool_activity_dict", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具字典主表" },
  { tableName: "t_marketing_tool_activity_dict_detail", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具字典详情表" },
  { tableName: "t_marketing_tool_activity_ds_20231220", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具活动表（备份）" },
  { tableName: "t_marketing_tool_activity_ext", instanceId: 162, dbName: "frxs_marketing_tool", comment: "工具扩展属性表" },
  { tableName: "t_marketing_tool_activity_index", instanceId: 162, dbName: "frxs_marketing_tool", comment: "索引表" },
  { tableName: "t_marketing_tool_activity_operation_journal", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具活动流水表" },
  { tableName: "t_marketing_tool_activity_rule_form", instanceId: 162, dbName: "frxs_marketing_tool", comment: "" },
  { tableName: "t_marketing_tool_activity_skusn_rel", instanceId: 162, dbName: "frxs_marketing_tool", comment: "工具活动skusn关联表" },
  { tableName: "t_marketing_tool_activity_source_type", instanceId: 162, dbName: "frxs_marketing_tool", comment: "工具活动创建来源类型表" },
  { tableName: "t_marketing_tool_activity_stats", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具活动统计表" },
  { tableName: "t_marketing_tool_activity_timing_task", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具定时任务表" },
  { tableName: "t_marketing_tool_activity_update_journal", instanceId: 162, dbName: "frxs_marketing_tool", comment: "" },
  { tableName: "t_marketing_tool_activity_upload", instanceId: 162, dbName: "frxs_marketing_tool", comment: "活动批量录入表" },
  { tableName: "t_marketing_tool_batch", instanceId: 162, dbName: "frxs_marketing_tool", comment: "批量发放表" },
  { tableName: "t_marketing_tool_batch_stats", instanceId: 162, dbName: "frxs_marketing_tool", comment: "批次统计表" },
  { tableName: "t_marketing_tool_custom_rule", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具个性化规则表" },
  { tableName: "t_marketing_tool_fund_business", instanceId: 162, dbName: "frxs_marketing_tool", comment: "工具出资业务方" },
  { tableName: "t_marketing_tool_resource", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具资源信息" },
  { tableName: "t_marketing_tool_rule_define_config", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具规则定义配置" },
  { tableName: "t_marketing_tool_rule_group", instanceId: 162, dbName: "frxs_marketing_tool", comment: "" },
  { tableName: "t_marketing_tool_rule_group_detail", instanceId: 162, dbName: "frxs_marketing_tool", comment: "" },
  { tableName: "t_marketing_tool_scope", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具范围表" },
  { tableName: "t_marketing_tool_template", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具模板" },
  { tableName: "t_points_trigger_config", instanceId: 162, dbName: "frxs_marketing_tool", comment: "" },
  { tableName: "t_rights_apply", instanceId: 162, dbName: "frxs_marketing_tool", comment: "权益申请表" },
  { tableName: "t_rights_apply_config", instanceId: 162, dbName: "frxs_marketing_tool", comment: "权益申请配置表" },
  { tableName: "t_rights_apply_his", instanceId: 162, dbName: "frxs_marketing_tool", comment: "权益申请日志表" },
  { tableName: "t_rights_apply_roster", instanceId: 162, dbName: "frxs_marketing_tool", comment: "权益申请运营名单表" },
  { tableName: "t_tool_activity_batch_create_record", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具批量创建记录" },
  { tableName: "t_custom_rule_ds_20231220", instanceId: 162, dbName: "frxs_marketing_tool", comment: "营销工具个性化规则表(备份)" },
  { tableName: "t_marketing_tool_issued_journal", instanceId: 162, dbName: "frxs_marketing_tool_0", comment: "营销工具发放流水表（0-127分片）", sharded: true },
  { tableName: "t_marketing_fission_activity", instanceId: 162, dbName: "marketing_million", comment: "裂变有礼活动" },
  { tableName: "t_marketing_fission_activity_inviter_invitee_rel", instanceId: 162, dbName: "marketing_million", comment: "被邀请者与邀请者关系" },
  { tableName: "t_marketing_fission_activity_inviter_rel", instanceId: 162, dbName: "marketing_million", comment: "邀请者参与活动关系" },
  { tableName: "t_marketing_fission_award", instanceId: 162, dbName: "marketing_million", comment: "奖品记录表" },
  { tableName: "t_marketing_fission_order", instanceId: 162, dbName: "marketing_million", comment: "订单记录表" },
  { tableName: "t_marketing_fission_relation", instanceId: 162, dbName: "marketing_million", comment: "" },
  { tableName: "t_marketing_fission_user", instanceId: 162, dbName: "marketing_million", comment: "用户信息" },
  { tableName: "t_marketing_million_member_activity", instanceId: 162, dbName: "marketing_million", comment: "百万兴店会员日活动表" },
  { tableName: "t_purchases_activity", instanceId: 162, dbName: "marketing_purchases", comment: "进货宝活动" },
  { tableName: "t_purchases_activity_business", instanceId: 162, dbName: "marketing_purchases", comment: "进货宝活动业务" },
  { tableName: "t_async_retry", instanceId: 162, dbName: "frxs_marketing_shop", comment: "异步重试任务表" },
  { tableName: "t_async_retry", instanceId: 162, dbName: "frxs_marketing_tool", comment: "异步重试任务表" },
  { tableName: "t_async_retry", instanceId: 162, dbName: "frxs_marketing_tool_0", comment: "异步重试任务表" },
  { tableName: "t_sequence", instanceId: 162, dbName: "frxs_marketing_tool", comment: "" },
  { tableName: "t_marketing_tool_ticket", instanceId: 149, dbName: "frxs_marketing_tool_2", comment: "已发放的电子券信息表（0-127分片）[先在162查，券数据在149/148/147]", sharded: true },

  // ── 实例 149: coupon-2-3 ──
  { tableName: "t_integral_account", instanceId: 149, dbName: "frxs_marketing_integral_2", comment: "积分账户（0-127分片）", sharded: true },
  { tableName: "t_integral_after_sale_detail", instanceId: 149, dbName: "frxs_marketing_integral_2", comment: "售后详情（0-127分片）", sharded: true },
  { tableName: "t_marketing_tool_issued_journal", instanceId: 149, dbName: "frxs_marketing_tool_2", comment: "营销工具发放流水表（0-127分片）", sharded: true },
  { tableName: "t_async_retry", instanceId: 149, dbName: "frxs_marketing_tool_2", comment: "异步重试任务表" },

  // ── 实例 148: coupon-4-5 ──
  { tableName: "t_integral_account", instanceId: 148, dbName: "frxs_marketing_integral_4", comment: "积分账户（0-127分片）", sharded: true },
  { tableName: "t_integral_after_sale_detail", instanceId: 148, dbName: "frxs_marketing_integral_4", comment: "售后详情（0-127分片）", sharded: true },
  { tableName: "t_marketing_tool_issued_journal", instanceId: 148, dbName: "frxs_marketing_tool_4", comment: "营销工具发放流水表（0-127分片）", sharded: true },
  { tableName: "t_async_retry", instanceId: 148, dbName: "frxs_marketing_tool_4", comment: "异步重试任务表" },

  // ── 实例 147: coupon-6-7 ──
  { tableName: "t_integral_account", instanceId: 147, dbName: "frxs_marketing_integral_6", comment: "积分账户（0-127分片）", sharded: true },
  { tableName: "t_integral_after_sale_detail", instanceId: 147, dbName: "frxs_marketing_integral_6", comment: "售后详情（0-127分片）", sharded: true },
  { tableName: "t_marketing_tool_issued_journal", instanceId: 147, dbName: "frxs_marketing_tool_6", comment: "营销工具发放流水表（0-127分片）", sharded: true },
  { tableName: "t_async_retry", instanceId: 147, dbName: "frxs_marketing_tool_6", comment: "异步重试任务表" },

  // ── 实例 488: polardb ──
  { tableName: "t_activity_award", instanceId: 488, dbName: "frxs_marketing_award", comment: "奖品" },
  { tableName: "t_award_issue_record", instanceId: 488, dbName: "frxs_marketing_award", comment: "" },
  { tableName: "t_delay_issue_record", instanceId: 488, dbName: "frxs_marketing_award", comment: "" },
  { tableName: "t_issue_award_template", instanceId: 488, dbName: "frxs_marketing_award", comment: "" },
  { tableName: "t_issue_fail_record", instanceId: 488, dbName: "frxs_marketing_award", comment: "" },
  { tableName: "t_issue_success_record", instanceId: 488, dbName: "frxs_marketing_award", comment: "" },
  { tableName: "t_original_request", instanceId: 488, dbName: "frxs_marketing_award", comment: "" },
  { tableName: "t_task_info", instanceId: 488, dbName: "frxs_marketing_award", comment: "任务信息表" },
  { tableName: "t_marketing_exchange_journal", instanceId: 488, dbName: "frxs_marketing_exchange", comment: "" },
  { tableName: "t_marketing_exchange_relation", instanceId: 488, dbName: "frxs_marketing_exchange", comment: "兑换物" },
  { tableName: "t_marketing_exchange_venue", instanceId: 488, dbName: "frxs_marketing_exchange", comment: "兑换场次" },
  { tableName: "t_notification_config_analysis_data", instanceId: 488, dbName: "frxs_marketing_hint", comment: "消息配置数据分析表" },
  { tableName: "t_notification_info", instanceId: 488, dbName: "frxs_marketing_hint", comment: "消息提醒表" },
  { tableName: "t_user_notice_info", instanceId: 488, dbName: "frxs_marketing_hint", comment: "用户微信消息提醒表" },
  { tableName: "t_user_remind_chance", instanceId: 488, dbName: "frxs_marketing_hint", comment: "用户机会提醒表" },
  { tableName: "t_user_remind_coupon", instanceId: 488, dbName: "frxs_marketing_hint", comment: "用户满减劵提醒表" },
  { tableName: "t_user_remind_xcoin", instanceId: 488, dbName: "frxs_marketing_hint", comment: "用户兴币提醒表" },
  { tableName: "t_activity_lottery_record", instanceId: 488, dbName: "frxs_marketing_lottery", comment: "抽奖履约记录表" },
  { tableName: "t_draw_lottery_record", instanceId: 488, dbName: "frxs_marketing_lottery", comment: "开奖记录表" },
  { tableName: "t_draw_participate_record", instanceId: 488, dbName: "frxs_marketing_lottery", comment: "抽奖参与记录表" },
  { tableName: "t_config_activity_business", instanceId: 488, dbName: "frxs_marketing_megrez", comment: "活动业务方配置表" },
  { tableName: "t_config_audit", instanceId: 488, dbName: "frxs_marketing_megrez", comment: "审批人申请人配置" },
  { tableName: "t_config_item_package", instanceId: 488, dbName: "frxs_marketing_megrez", comment: "营销日历商品包" },
  { tableName: "t_submission_activity", instanceId: 488, dbName: "frxs_marketing_megrez", comment: "活动提报数据主表" },
  { tableName: "t_submission_activity_ext", instanceId: 488, dbName: "frxs_marketing_megrez", comment: "活动提报设计需求表" },
  { tableName: "t_submission_activity_item", instanceId: 488, dbName: "frxs_marketing_megrez", comment: "提报活动商品表" },
  { tableName: "t_sys_dict_data", instanceId: 488, dbName: "frxs_marketing_megrez", comment: "字典数据表" },
  { tableName: "t_sys_dict_type", instanceId: 488, dbName: "frxs_marketing_megrez", comment: "字典类型表" },
  { tableName: "t_sys_oper_log", instanceId: 488, dbName: "frxs_marketing_megrez", comment: "操作日志记录" },
  { tableName: "t_temporary_change", instanceId: 488, dbName: "frxs_marketing_megrez", comment: "活动提报临时变更申请表" },
  { tableName: "t_invite_code", instanceId: 488, dbName: "frxs_marketing_relationship", comment: "" },
  { tableName: "t_invite_relationship", instanceId: 488, dbName: "frxs_marketing_relationship", comment: "邀请关系表" },
  { tableName: "t_referrer_relationship", instanceId: 488, dbName: "frxs_marketing_relationship", comment: "" },
  { tableName: "t_relationship_config", instanceId: 488, dbName: "frxs_marketing_relationship", comment: "关系活动配置表" },
  { tableName: "t_store_referral_relationship", instanceId: 488, dbName: "frxs_marketing_relationship", comment: "门店推荐关系表" },
  { tableName: "t_transaction_relationship", instanceId: 488, dbName: "frxs_marketing_relationship", comment: "" },
  { tableName: "t_rule_info", instanceId: 488, dbName: "frxs_marketing_rule_center", comment: "规则信息表" },
  { tableName: "t_activity_trans", instanceId: 488, dbName: "frxs_marketing_trans", comment: "活动资产表" },
  { tableName: "t_activity_trans_record", instanceId: 488, dbName: "frxs_marketing_trans", comment: "活动资产流水表" },
  { tableName: "t_cash_issue_record", instanceId: 488, dbName: "frxs_marketing_trans", comment: "现金发放记录表" },
  { tableName: "t_cash_merge_issue", instanceId: 488, dbName: "frxs_marketing_trans", comment: "合并发放记录表" },
  { tableName: "t_subject_award_daily", instanceId: 488, dbName: "frxs_marketing_trans", comment: "" },
  { tableName: "t_subject_award_day_journal", instanceId: 488, dbName: "frxs_marketing_trans", comment: "日奖励流水" },
  { tableName: "t_subject_award_journal", instanceId: 488, dbName: "frxs_marketing_trans", comment: "奖励流水" },
  { tableName: "t_subject_award_record", instanceId: 488, dbName: "frxs_marketing_trans", comment: "" },
  { tableName: "t_subject_award_stat", instanceId: 488, dbName: "frxs_marketing_trans", comment: "" },
  { tableName: "t_subject_award_total", instanceId: 488, dbName: "frxs_marketing_trans", comment: "总奖励流水" },
  { tableName: "t_subject_issue_bonus", instanceId: 488, dbName: "frxs_marketing_trans", comment: "主体奖励金表" },
  { tableName: "t_async_retry", instanceId: 488, dbName: "frxs_marketing_award", comment: "异步重试任务表" },
  { tableName: "t_async_retry", instanceId: 488, dbName: "frxs_marketing_exchange", comment: "异步重试任务表" },
  { tableName: "t_async_retry", instanceId: 488, dbName: "frxs_marketing_relationship", comment: "异步重试任务表" },
  { tableName: "t_async_retry", instanceId: 488, dbName: "frxs_marketing_trans", comment: "异步重试任务表" },
  { tableName: "t_sequence", instanceId: 488, dbName: "frxs_marketing_award", comment: "" },
  { tableName: "t_sequence", instanceId: 488, dbName: "frxs_marketing_exchange", comment: "" },
  { tableName: "t_sequence", instanceId: 488, dbName: "frxs_marketing_rule_center", comment: "" },
  { tableName: "t_zxsy_relationship", instanceId: 488, dbName: "frxs_marketing_relationship", comment: "" },
];

// 实例元信息
export const INSTANCE_META: Record<number, { group: string; name: string }> = {
  150: { group: "marketing-base", name: "营销基础领域" },
  162: { group: "coupon-0-1", name: "券0-1领域" },
  149: { group: "coupon-2-3", name: "券2-3领域" },
  148: { group: "coupon-4-5", name: "券4-5领域" },
  147: { group: "coupon-6-7", name: "券6-7领域" },
  488: { group: "polardb", name: "polarDB" },
};

/**
 * 根据表名查找 instanceId 和 dbName。
 * 支持精确匹配（含完整 _N 后缀）和分片表模糊匹配。
 */
export function lookupTable(tableName: string): LookupResult {
  const exact = TABLE_MAP.find((t) => t.tableName === tableName) ?? null;

  // 尝试去掉分片后缀 _N 或 _NN 或 _NNN 再匹配
  const baseName = tableName.replace(/_\d{1,3}$/, "");
  const isSharded = baseName !== tableName;

  let allMatches = TABLE_MAP.filter((t) => t.tableName === baseName);

  // 如果去分片后没找到，尝试用输入的原始名模糊匹配
  if (allMatches.length === 0) {
    allMatches = TABLE_MAP.filter(
      (t) =>
        t.tableName === tableName ||
        tableName.includes(t.tableName) ||
        t.tableName.includes(tableName)
    );
  }

  // 如果还是没有，尝试关键词匹配
  if (allMatches.length === 0) {
    const terms = tableName.replace(/^t_/, "").split("_");
    allMatches = TABLE_MAP.filter((t) =>
      terms.every((term) => t.tableName.includes(term))
    );
  }

  return {
    exact,
    fuzzy: allMatches.filter((t) => t.tableName !== baseName || !isSharded),
    allMatches,
  };
}
