export interface CmsPageData {
  slug: string
  title: string
  content: string
}

export interface CmsPageUpdate {
  title: string
  content: string
}

export interface CmsPageCreate {
  slug: string
  title: string
  content: string
}

export interface CmsPageUpdateResponse {
  success: true
}
