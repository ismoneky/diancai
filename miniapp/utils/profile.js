// 草稿只在当前页面存在。微信临时路径只用于预览，不持久化、不随请求提交。
export function profileDraft(user = {}) {
  return {
    avatar:user.avatar ?? 0, preview:'', avatarData:'', reading:false,
    nickname:user.needsProfile ? '' : user.nickname ?? user.name ?? '',
    wxNickname:user.wxNickname || '', taste:user.taste || '', avoid:user.avoid || ''
  }
}

export function profileData(form) {
  const { avatar,avatarData,nickname,wxNickname }=form
  return {avatar,nickname:nickname.trim(),wxNickname:wxNickname.trim(),...(avatarData && {avatarData})}
}

export const displayName = form => form.nickname.trim() || form.wxNickname.trim()
