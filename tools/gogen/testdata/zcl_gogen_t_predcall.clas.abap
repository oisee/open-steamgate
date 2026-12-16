* Unmeasured: ABAP keyword documentation, predicative method call: the
* condition is true when the result is not initial (#991).
CLASS zcl_gogen_t_predcall DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS constructor IMPORTING iv TYPE i.
    METHODS is_ready RETURNING VALUE(result) TYPE abap_bool.
    METHODS next RETURNING VALUE(result) TYPE abap_bool.
    METHODS count RETURNING VALUE(result) TYPE i.
    METHODS text RETURNING VALUE(result) TYPE string.
    METHODS self RETURNING VALUE(result) TYPE REF TO zcl_gogen_t_predcall.
    CLASS-METHODS yes RETURNING VALUE(result) TYPE abap_bool.
    CLASS-METHODS run RETURNING VALUE(rv) TYPE string.
  PRIVATE SECTION.
    DATA mv TYPE i.
    DATA left TYPE i.
    METHODS own RETURNING VALUE(result) TYPE abap_bool.
ENDCLASS.
CLASS zcl_gogen_t_predcall IMPLEMENTATION.
  METHOD constructor.
    mv = iv.
    left = iv.
  ENDMETHOD.
  METHOD is_ready.
    IF mv > 0.
      result = abap_true.
    ENDIF.
  ENDMETHOD.
  METHOD next.
    IF left > 0.
      left = left - 1.
      result = abap_true.
    ENDIF.
  ENDMETHOD.
  METHOD count.
    result = mv.
  ENDMETHOD.
  METHOD text.
    IF mv > 0.
      result = |{ mv }|.
    ENDIF.
  ENDMETHOD.
  METHOD self.
    IF mv > 0.
      result = me.
    ENDIF.
  ENDMETHOD.
  METHOD yes.
    result = abap_true.
  ENDMETHOD.
  METHOD own.
    IF is_ready( ) AND me->count( ).
      result = abap_true.
    ENDIF.
  ENDMETHOD.
  METHOD run.
    DATA(on) = NEW zcl_gogen_t_predcall( 3 ).
    DATA(off) = NEW zcl_gogen_t_predcall( 0 ).
    DATA steps TYPE i.
    IF on->is_ready( ).
      rv = rv && `a`.
    ENDIF.
    IF off->is_ready( ).
      rv = rv && `!`.
    ELSE.
      rv = rv && `b`.
    ENDIF.
    IF NOT off->is_ready( ).
      rv = rv && `c`.
    ENDIF.
    WHILE on->next( ).
      steps = steps + 1.
    ENDWHILE.
    IF on->count( ) AND NOT off->count( ).
      rv = rv && `d`.
    ENDIF.
    IF on->text( ) AND NOT off->text( ).
      rv = rv && `e`.
    ENDIF.
    IF on->self( ) AND NOT off->self( ).
      rv = rv && `f`.
    ENDIF.
    IF zcl_gogen_t_predcall=>yes( ) OR off->is_ready( ).
      rv = rv && `g`.
    ENDIF.
    IF on->self( )->is_ready( ).
      rv = rv && `h`.
    ENDIF.
    IF on->own( ) AND NOT off->own( ).
      rv = rv && `i`.
    ENDIF.
    rv = |{ rv }/{ steps }|.
  ENDMETHOD.
ENDCLASS.
