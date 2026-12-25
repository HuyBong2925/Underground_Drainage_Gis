// Third-party Imports
import styled from '@emotion/styled'

// Type Imports
import type { MenuProps } from '../../components/vertical-menu/Menu'

// Util Imports
import { menuClasses } from '../../utils/menuClasses'

const StyledVerticalMenuImpl = styled.nav<Pick<MenuProps, 'rootStyles'>>`
  & > ul > :first-of-type {
    margin-block-start: 0;
  }
  &.${menuClasses.root} {
    ${({ rootStyles }) => rootStyles}
  }
`

const StyledVerticalMenu: React.ComponentType<
  Pick<MenuProps, 'rootStyles'> & React.HTMLAttributes<HTMLElement> & React.RefAttributes<HTMLElement>
> = StyledVerticalMenuImpl

export default StyledVerticalMenu
