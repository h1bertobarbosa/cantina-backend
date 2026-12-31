import { validate } from 'class-validator';
import { ManageClientDependencyDto } from './manage-client-dependency.dto';

describe('ManageClientDependencyDto', () => {
  it.each([undefined, '', '   ', 'abc'])(
    'rejects an empty or malformed dependent client id: %p',
    async (dependentClientId) => {
      const dto = new ManageClientDependencyDto();
      dto.dependentClientId = dependentClientId;

      const errors = await validate(dto);

      expect(errors[0]?.property).toBe('dependentClientId');
    },
  );

  it('accepts a valid dependent client id', async () => {
    const dto = new ManageClientDependencyDto();
    dto.dependentClientId = '01a2c974-9ef4-755c-94f8-b403e15b9ada';

    await expect(validate(dto)).resolves.toEqual([]);
  });
});
